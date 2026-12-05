# AI_AND_DATA_SPEC.md — Open Food Facts y Motor BYOK / Ollama

Este documento especifica en detalle los dos pilares técnicos diferenciales de **OpenMacros**:
1. La integración limpia, respetuosa y tolerante a datos imperfectos con **Open Food Facts**.
2. El contrato de prompts, validación JSON y experiencia *Human-in-the-Loop* para registro por foto y lenguaje natural (BYOK / Ollama).

---

## 1. Integración con Open Food Facts (Código de barras + Búsqueda)

### 1.1 Endpoints y política de uso
- **Lookup por código de barras (API v2):**
  ```text
  GET https://world.openfoodfacts.org/api/v2/product/{barcode}.json?fields=code,product_name,product_name_es,product_name_en,brands,serving_size,serving_quantity,nutriments,completeness
  ```
- **Búsqueda por texto (bajo demanda, debounce 350 ms):**
  ```text
  GET https://world.openfoodfacts.org/cgi/search.pl?search_terms={query}&search_simple=1&action=process&json=1&page_size=20&fields=code,product_name,product_name_es,product_name_en,brands,serving_size,serving_quantity,nutriments
  ```
- **Cabecera respetuosa:** enviar `User-Agent` (cuando el entorno lo permite) o identificar la app según las guías de Open Food Facts, limitando la tasa de peticiones (`<= 2 req/s`) y cancelando búsquedas obsoletas con `AbortController`.
- **Atribución abierta:** mostrar en `Ajustes → Acerca de` la atribución oficial **Open Food Facts (ODbL)** y, cuando un código escaneado no exista o tenga datos incompletos, ofrecer un enlace externo opcional para contribuir el producto a Open Food Facts.

### 1.2 Normalización de nutrientes (manejo de datos sucios)
Open Food Facts es comunitaria y contiene inconsistencias frecuentes. El normalizador (`src/services/openFoodFacts.ts`) debe aplicar estas reglas estrictas:

1. **Prioridad de calorías (`kcal_per_100g`):**
   - Usar `nutriments['energy-kcal_100g']` si es finito y `>= 0`.
   - Si falta pero existe `nutriments['energy-kj_100g']`, convertir `kj / 4.184`.
   - Si ambos faltan pero hay macros (`P`, `C`, `F`), estimar `4*P + 4*C + 9*F` y marcar el alimento con bandera `estimatedKcal: true` para avisar al usuario.
2. **Sanity checks (anti-datos corruptos):**
   - Rechazar o marcar para revisión manual si `kcal_per_100g > 950` (ni el aceite puro supera ~900 kcal/100g) o si `protein + carbs + fat > 105 g` por 100 g.
   - Clamping a `0` ante valores negativos o `NaN`.
3. **Nombre localizado:** elegir `product_name_{locale}` → `product_name` → `"Producto sin nombre (EAN)"`.
4. **Ración por defecto:** si `serving_quantity` es numérico y `> 0` y `<= 2000`, usar ese valor como `default_serving_g` con `serving_size` como etiqueta; si no, `100 g`.
5. **Cacheo automático en SQLite:** todo producto resuelto con éxito por código de barras se inserta/actualiza en `foods` con `id = "off:" + barcode` y `source = 'off'`, quedando disponible **instantáneamente y sin internet** para futuros escaneos.

---

## 2. Motor de IA Opcional (BYOK y Ollama Local)

### 2.1 Contrato de salida estructurada (Zod Schema)
Toda respuesta de cualquier proveedor (OpenAI, Anthropic, Gemini, OpenRouter u Ollama) debe parsearse y validarse estrictamente contra este esquema antes de llegar a la UI:

```ts
import { z } from 'zod';

export const AiMealItemSchema = z.object({
  name: z.string().min(1).max(120),
  estimated_grams: z.number().positive().max(5000),
  serving_note: z.string().max(80).optional(), // ej. "2 huevos medianos", "1 rebanada"
  kcal: z.number().min(0).max(5000),
  protein_g: z.number().min(0).max(500),
  carbs_g: z.number().min(0).max(1000),
  fat_g: z.number().min(0).max(500),
  fiber_g: z.number().min(0).max(200).default(0),
  confidence: z.enum(['high', 'medium', 'low']),
  assumptions: z.string().max(160).optional(), // ej. "Asumido aceite de oliva (1 cda)"
});

export const AiMealParseResultSchema = z.object({
  meal_summary: z.string().max(120),
  items: z.array(AiMealItemSchema).min(1).max(20),
  warnings: z.array(z.string().max(160)).default([]),
});
```

### 2.2 Reglas matemáticas de verificación post-IA
Los LLMs a veces devuelven macros cuyas calorías no cuadran (`4P + 4C + 9F`). Al recibir la respuesta:
- Calcular `macroKcal = protein_g * 4 + carbs_g * 4 + fat_g * 9`.
- Si la diferencia entre `kcal` y `macroKcal` supera el `20%` (y `kcal > 30`), mostrar una nota discreta de aviso en esa fila para que el usuario revise el peso o las calorías antes de guardar.
- Al editar el campo `estimated_grams` en la pantalla de staging, **recalcular proporcionalmente** `kcal`, `protein_g`, `carbs_g`, `fat_g` y `fiber_g` en vivo sin volver a llamar a la IA.

### 2.3 System Prompt canónico (`src/services/ai/prompt.ts`)

```text
You are a precise nutrition estimation assistant for a local-first macro tracker.
Your task is to break down the user's meal (from text, photo, or both) into individual food items with realistic gram weights and macronutrients.

Rules:
1. Respond ONLY with valid JSON matching the exact requested schema. No markdown fences, no prose outside JSON.
2. Decompose composite meals into distinct, editable ingredients (e.g., separate chicken breast, cooked white rice, and cooking oil/sauce when visible or implied).
3. Use standard USDA / European nutritional references for cooked vs. raw weights (specify cooked/raw in the item name when relevant).
4. Keep kcal consistent with macros: kcal ≈ 4*protein_g + 4*carbs_g + 9*fat_g.
5. Set confidence:
   - "high" when exact weights or packaged items are explicitly stated/visible.
   - "medium" for visually clear portions on a plate.
   - "low" when hidden ingredients (oils, sauces, fillings) or ambiguous portion sizes are estimated — and explain briefly in "assumptions".
6. Write item names in the user's requested locale ({locale}).
7. If the image does not show food or the input is not a meal, return an empty items error via warnings rather than hallucinating nutrients.
```

### 2.4 Matriz de proveedores soportados

| Proveedor | Endpoint por defecto | Formato JSON | Visión (Foto) | Notas técnicas |
| --- | --- | --- | --- | --- |
| **Ollama (Local)** | `http://localhost:11434/v1/chat/completions` | `response_format: { type: 'json_object' }` | Sí (`qwen2.5vl`, `llama3.2-vision`, `gemma3`) | Gratis y 100% local. Requiere `OLLAMA_ORIGINS` si se abre desde otro puerto/dominio. |
| **OpenAI (BYOK)** | `https://api.openai.com/v1/chat/completions` | `response_format: { type: 'json_schema', strict: true }` | Sí (`gpt-4o-mini`, `gpt-4o`) | Muy barato (~0,001 € por comida con imagen 1024 px). |
| **Anthropic (BYOK)** | `https://api.anthropic.com/v1/messages` | Tool / JSON prompt + extractor | Sí (`claude-haiku-4-5`, `claude-sonnet-4-5`) | Requiere cabecera `anthropic-dangerous-direct-browser-access: true`. |
| **Gemini (BYOK)** | `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` | `responseMimeType: "application/json"` + `responseSchema` | Sí (`gemini-2.5-flash`) | Excelente velocidad y tier gratuito de pruebas para desarrolladores. |
| **OpenRouter (BYOK)** | `https://openrouter.ai/api/v1/chat/completions` | Compatible OpenAI | Depende del modelo | Permite elegir cualquier modelo con una sola clave. |

### 2.5 Preprocesado de imágenes en cliente (`imagePreprocess.ts`)
Antes de enviar una foto a BYOK o Ollama:
1. Leer en `<canvas>` respetando orientación EXIF (automático con `createImageBitmap`).
2. Escalar manteniendo proporción a máximo `1024 px` en el lado largo.
3. Exportar a `image/jpeg` calidad `0.80` (reduce una foto de 4 MB de iPhone a ~120 KB → 80% menos coste de tokens y 5× más rápido).
4. **No guardar fotos en SQLite** por defecto (evita inflar la DB y protege la privacidad); la foto se mantiene en memoria durante la confirmación. La opción de guardar miniatura conserva en el diario un JPEG de 144 × 144 píxeles y lo incluye en las copias JSON y SQLite.

### 2.6 Modo Demo Simulado de IA (sin API key)
Para que cualquier visitante de `Show HN`, GitHub o Upwork pueda **ver y probar el flujo completo de IA sin meter una clave**:
- Botón discreto `Probar ejemplo IA (sin API key)` con 3 ejemplos realistas pre-cocinados (1 texto en español, 1 texto en inglés y 1 foto de plato de muestra) que pasan exactamente por el mismo flujo de validación Zod y la misma pantalla de staging editable.
