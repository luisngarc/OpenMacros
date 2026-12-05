# ARCHITECTURE.md — Arquitectura Técnica de OpenMacros

## 1. Principios de arquitectura

1. **Verdaderamente *Local-First* (SQLite real en cliente):** la fuente de verdad es un archivo SQLite gestionado en el navegador mediante **OPFS** (*Origin Private File System*) dentro de un Web Worker. Cero backend propietario, cero latencia de red para el flujo diario y exportación literal del archivo `.sqlite`.
2. **Cero fricción de prueba + Auto-alojable en 1 comando:** compilado como aplicación estática **PWA** instalable en iOS, Android y Desktop. Un visitante de `Show HN` prueba la app en 2 segundos desde la URL pública, y un usuario de `r/selfhosted` levanta su propia copia con `docker run` o `nginx` estático.
3. **IA estrictamente opcional y sin intermediarios:** si el usuario no configura IA, la app no carga ni invoca ningún cliente LLM. Si configura BYOK o Ollama, las peticiones salen directamente del dispositivo del usuario al proveedor elegido, con validación estricta de salida JSON (`zod`).
4. **Privacidad demostrable:** ninguna llamada de telemetría, ningún SDK externo, ninguna clave BYOK mezclada dentro de los backups exportables.

---

## 2. Stack recomendado

| Capa | Elección recomendada | Por qué |
| --- | --- | --- |
| **Framework** | **Vite + React 19 + TypeScript (strict)** | Arranque instantáneo, soporte excelente de Web Workers/WASM, despliegue estático trivial. |
| **Estilos** | **CSS Modules / CSS nativo con Custom Properties** *(o Tailwind v4 + tokens CSS)* | Control preciso de temas claro/oscuro, `tabular-nums`, bottom sheets y bundle mínimo. |
| **Base de datos local** | **`@sqlite.org/sqlite-wasm` (Worker + OPFS)** con fallback automático a **`IndexedDB` / `sql.js`** | SQLite real con FTS5, transacciones ACID, migraciones versionadas y descarga directa del `.sqlite`. El fallback evita roturas en modo incógnito o navegadores sin OPFS. |
| **Escáner de códigos** | **`BarcodeDetector` nativo** + fallback **`@zxing/browser`** (o `zbar-wasm`) | Usa aceleración nativa cuando existe y funciona de forma fiable en Safari iOS y Firefox con `getUserMedia`. |
| **Validación y esquemas** | **`zod`** | Valida respuestas de Open Food Facts, JSON de LLMs (BYOK/Ollama) e importaciones de backup. |
| **PWA / Offline** | **`vite-plugin-pwa` (Workbox)** | Precarga assets estáticos y WASM para uso 100% offline en modo avión. |
| **Iconos** | **`lucide-react`** | Limpio, ligero y consistente con trazo `1.75px`. |
| **Testing** | **`Vitest`** (unit + DB/parser tests) + **`Playwright`** (E2E desktop + mobile WebKit + offline) | Garantiza exactitud matemática, migraciones seguras y flujo móvil real. |

---

## 3. Diagrama de arquitectura

```mermaid
flowchart TB
    subgraph Browser["Dispositivo del Usuario (100% Local / PWA)"]
        UI["React 19 UI\n(Diary, Scanner, AI Sheet, Trends)"]
        State["Store & Queries\n(Optimistic local hooks)"]
        Worker["DB Web Worker\n(SQLite WASM + FTS5)"]
        OPFS[("OPFS / IndexedDB\nopenmacros.sqlite")]
        KeyStore["Local Key Vault\n(localStorage / sessionStorage\nAislado de SQLite)"]
        Scanner["Camera Barcode Engine\n(BarcodeDetector / ZXing)"]
        ImgPrep["Client Image Preprocessor\n(Canvas resize <= 1024px JPEG)"]
    end

    subgraph External["Servicios Externos (Opcionales y Bajo Demanda)"]
        OFF["Open Food Facts API v2\n(Solo si barcode no está en caché)"]
        LLM["BYOK Provider\n(OpenAI / Anthropic / Gemini / OpenRouter)"]
        Ollama["Ollama Local\n(http://localhost:11434)"]
    end

    UI <--> State
    State <--> Worker
    Worker <--> OPFS
    UI --> Scanner
    Scanner --> Worker
    Scanner -. "Cache miss" .-> OFF
    UI --> ImgPrep
    ImgPrep -. "Si usuario usa IA" .-> LLM
    ImgPrep -. "Si usuario usa Ollama" .-> Ollama
    KeyStore -. "API key solo en header" .-> LLM
```

---

## 4. Cabeceras COOP/COEP para SQLite OPFS

`@sqlite.org/sqlite-wasm` con OPFS (`sqlite3_vfs` síncrono de alto rendimiento) requiere `SharedArrayBuffer` y por tanto cabeceras **Cross-Origin Isolation**:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

- En desarrollo (`vite.config.ts`): configurar `server.headers` con COOP/COEP.
- En producción (`public/_headers` para Cloudflare Pages/Netlify, `vercel.json` para Vercel y `nginx.conf` en Docker): incluir ambas cabeceras.
- **Fallback resiliente obligatorio:** si el entorno no tiene `crossOriginIsolated === true` (por ejemplo, incrustado en un iframe o navegador antiguo), el Worker cae automáticamente a persistencia en `IndexedDB` (guardando el buffer binario SQLite tras cada transacción con debounce de 250 ms) sin romper ninguna funcionalidad.

---

## 5. Modelo de datos SQLite (`src/db/migrations/001_init.sql`)

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- Catálogo unificado: alimentos de Open Food Facts cacheados, personalizados y recetas
CREATE TABLE foods (
  id TEXT PRIMARY KEY,                      -- UUID o "off:<barcode>"
  barcode TEXT UNIQUE,                      -- EAN-13 / UPC-A (nullable)
  name TEXT NOT NULL,
  brand TEXT,
  source TEXT NOT NULL CHECK (source IN ('off', 'custom', 'recipe', 'ai')),
  kcal_per_100g REAL NOT NULL,
  protein_per_100g REAL NOT NULL,
  carbs_per_100g REAL NOT NULL,
  fat_per_100g REAL NOT NULL,
  fiber_per_100g REAL DEFAULT 0,
  sugar_per_100g REAL DEFAULT 0,
  sodium_mg_per_100g REAL DEFAULT 0,
  default_serving_g REAL NOT NULL DEFAULT 100,
  default_serving_label TEXT DEFAULT '100 g',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  use_count INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Índice de búsqueda instantánea FTS5
CREATE VIRTUAL TABLE foods_fts USING fts5(
  name,
  brand,
  content='foods',
  content_rowid='rowid'
);

-- Ingredientes de una receta (cuando foods.source = 'recipe')
CREATE TABLE recipe_items (
  id TEXT PRIMARY KEY,
  recipe_food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  ingredient_food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT,
  grams REAL NOT NULL CHECK (grams > 0)
);

-- Registro diario de comidas (desnormaliza snapshot nutricional para preservar histórico)
CREATE TABLE diary_entries (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,                       -- YYYY-MM-DD (zona horaria local del usuario)
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snacks')),
  food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
  food_name TEXT NOT NULL,
  brand TEXT,
  grams REAL NOT NULL CHECK (grams > 0),
  serving_label TEXT,
  kcal REAL NOT NULL,
  protein_g REAL NOT NULL,
  carbs_g REAL NOT NULL,
  fat_g REAL NOT NULL,
  fiber_g REAL NOT NULL DEFAULT 0,
  logged_via TEXT NOT NULL CHECK (logged_via IN ('search', 'barcode', 'ai_text', 'ai_photo', 'recipe', 'quick', 'copy')),
  created_at TEXT NOT NULL
);

CREATE INDEX idx_diary_date_slot ON diary_entries(date, meal_slot);

-- Objetivos diarios (permite histórico si el usuario cambia de volumen a definición)
CREATE TABLE daily_targets (
  effective_from TEXT PRIMARY KEY,          -- YYYY-MM-DD
  kcal_target REAL NOT NULL,
  protein_g_target REAL NOT NULL,
  carbs_g_target REAL NOT NULL,
  fat_g_target REAL NOT NULL,
  fiber_g_target REAL NOT NULL DEFAULT 30,
  water_ml_target INTEGER NOT NULL DEFAULT 2500
);

-- Registro diario de agua y peso corporal
CREATE TABLE daily_metrics (
  date TEXT PRIMARY KEY,                    -- YYYY-MM-DD
  water_ml INTEGER NOT NULL DEFAULT 0,
  weight_kg REAL,
  notes TEXT
);

-- Preferencias no sensibles (NUNCA guardar API keys aquí)
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);
```

### Decisiones clave del modelo de datos
1. **Snapshots en `diary_entries`:** si el usuario edita una receta o corrige un alimento hoy, sus registros de hace 2 meses no se alteran retroactivamente.
2. **Fechas locales (`YYYY-MM-DD`):** las comidas pertenecen al día calendario local del usuario, nunca a UTC (evita que una cena a las 23:30 en España salte al día siguiente).
3. **Aislamiento de secretos:** las API keys BYOK **jamás** se escriben en `app_settings` ni en SQLite, de modo que al exportar `.sqlite` o `.json` es estructuralmente imposible filtrar una clave privada.

---

## 6. Estructura de carpetas recomendada (al implementar)

```text
OpenMacros/
├── docs/                          # Especificación completa (ya creada)
├── public/
│   ├── _headers                   # COOP/COEP + caché inmutable
│   └── icons/                     # Iconos PWA (192, 512, maskable)
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   ├── tokens.css
│   │   └── app.css
│   ├── db/
│   │   ├── worker.ts              # SQLite WASM + OPFS / IndexedDB fallback
│   │   ├── client.ts              # RPC tipado UI <-> Worker
│   │   ├── migrations/
│   │   │   └── 001_init.sql
│   │   ├── repositories/          # foodsRepo, diaryRepo, targetsRepo, metricsRepo
│   │   └── exportImport.ts        # CSV, JSON schema-validated, .sqlite raw export
│   ├── domain/
│   │   ├── nutrition.ts           # Cálculos exactos, redondeo consistente, TDEE
│   │   └── demoSeed.ts            # Generador determinista de 7 días de demo realista
│   ├── services/
│   │   ├── openFoodFacts.ts       # API v2 barcode + search + normalizador Zod
│   │   ├── barcodeScanner.ts      # BarcodeDetector + ZXing fallback
│   │   ├── imagePreprocess.ts     # Compresión/redimensionado Canvas <= 1024px
│   │   └── ai/
│   │       ├── types.ts           # Contrato único AiProvider + Zod schema
│   │       ├── prompt.ts          # Prompt estructurado y reglas de estimación
│   │       ├── keyVault.ts        # localStorage / sessionStorage aislado
│   │       ├── openaiCompat.ts    # OpenAI, OpenRouter, Ollama (/v1/chat/completions)
│   │       ├── anthropic.ts       # Messages API (direct browser header)
│   │       └── gemini.ts          # Gemini generateContent JSON schema
│   ├── components/
│   │   ├── MacroDashboardCard.tsx
│   │   ├── MealSection.tsx
│   │   ├── QuickAddSheet.tsx
│   │   ├── BarcodeScannerView.tsx
│   │   ├── AiMealLoggerSheet.tsx
│   │   ├── FoodEditorModal.tsx
│   │   ├── RecipeBuilderModal.tsx
│   │   ├── TrendsView.tsx
│   │   └── SettingsView.tsx
│   └── i18n/
│       └── strings.ts             # EN (default) / ES
├── tests/
│   ├── unit/
│   └── e2e/
├── Dockerfile                     # Nginx + COOP/COEP para r/selfhosted
├── docker-compose.yml
└── README.md
```

---

## 7. Seguridad, CORS y modelo de amenazas (BYOK + Self-Host)

- **Llamadas directas desde navegador a proveedores IA:**
  - **OpenAI / OpenRouter / Gemini:** soportan CORS directo desde el navegador con API key del usuario.
  - **Anthropic:** requiere la cabecera oficial `anthropic-dangerous-direct-browser-access: true` para acceso directo desde cliente; OpenMacros la documenta con total transparencia en `Ajustes`.
  - **Ollama local (`http://localhost:11434`):** requiere iniciar Ollama con `OLLAMA_ORIGINS="*"` (o el origen exacto de OpenMacros). La UI muestra el comando exacto para macOS/Linux/Windows si detecta un fallo CORS.
- **Almacenamiento de API Keys:** el usuario elige entre:
  - `Solo esta sesión` (`sessionStorage`, se borra al cerrar la pestaña).
  - `Recordar en este navegador` (`localStorage`, con aviso claro de que cualquier extensión maliciosa podría leerlo).
- **Content Security Policy (CSP):** sin `eval`, sin scripts remotos de terceros, `connect-src` restringido al origen propio, `world.openfoodfacts.org`, los endpoints oficiales de IA y `http://localhost:*` / `http://127.0.0.1:*`.

---

## 8. Presupuesto de rendimiento

| Métrica | Objetivo |
| --- | --- |
| JS inicial (gzip, excl. WASM diferido) | `< 95 KB` |
| Arranque interactivo (TTI en móvil 4G) | `< 1.4 s` |
| Búsqueda FTS5 en 5.000 alimentos locales | `< 15 ms` |
| Registro de un alimento en SQLite | `< 40 ms` |
| Tamaño imagen enviada a IA tras compresión | `< 180 KB` (máx. `1024px`, JPEG 0.8) |
| Lighthouse Performance / Accessibility / PWA | `>= 95` / `>= 98` / `Pass` |
