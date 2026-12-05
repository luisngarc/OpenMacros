# BACKLOG.md — Backlog Ágil de OpenMacros

Organizado en **6 sprints** (Sprint 0 a Sprint 5) para construir **OpenMacros** con arquitectura *local-first* impecable, pruebas automatizadas y calidad lista para `Show HN` / GitHub Trending.

**Convenciones:**
- **Prioridad:** `P0` (imprescindible MVP) · `P1` (alto impacto diferencial) · `P2` (post-MVP / comunidad)
- **Talla:** `S` (< 2h) · `M` (2–5h) · `L` (1 día)

---

## Sprint 0 — Cimientos, SQLite Local y Sistema de Diseño
**Objetivo:** repositorio limpio con Vite + React 19 + TypeScript, tokens visuales claro/oscuro, SQLite WASM (OPFS + fallback) y núcleo matemático testeado.

| ID | Historia / Tarea | Pri | Talla | Criterios de aceptación (DoD) |
| --- | --- | --- | --- | --- |
| **OM-001** | Inicializar Vite + React 19 + TypeScript strict + Vitest + Playwright + `vite-plugin-pwa` | P0 | S | `npm run dev`, `npm run build`, `npm run typecheck` y `npm test` en verde; cabeceras COOP/COEP configuradas en dev y producción (`_headers`, `vercel.json`). |
| **OM-002** | Implementar sistema de tokens (`tokens.css`) Light/Dark, fuentes (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono`) y utilidad `tabular-nums` | P0 | S | Contraste WCAG AA en claro y oscuro; cambio de tema persistido sin parpadeo al recargar (FOUC). |
| **OM-003** | Implementar Worker de SQLite WASM (`src/db/worker.ts`) sobre OPFS con fallback automático a IndexedDB y migración `001_init.sql` (incl. FTS5) | P0 | L | Crea tablas e índices, persiste entre recargas, detecta ausencia de OPFS y degrada limpiamente a IndexedDB; tests unitarios de CRUD y FTS5 en verde. |
| **OM-004** | Implementar capa de dominio `nutrition.ts` (cálculo por gramos, totales del día, reparto porcentual, calculadora TDEE Mifflin-St Jeor) + unit tests | P0 | M | Redondeo consistente, manejo de `0 g` y decimales; 100% de cobertura en fórmulas de macros y TDEE. |
| **OM-005** | Crear diccionario bilingüe `EN / ES` (`src/i18n/strings.ts`) y formateador de unidades (`g / oz`, `kg / lb`) | P1 | S | Inglés por defecto (audiencia GitHub/`Show HN`), cambio instantáneo a español sin recargar página. |
| **OM-006** | Crear generador determinista de **Modo Demo** (`demoSeed.ts`: 7 días de comidas variadas + peso + recetas + objetivos) | P0 | S | Botón 1-clic carga datos realistas y otro botón los limpia completamente sin dejar residuos en SQLite. |

---

## Sprint 1 — Diario Nutricional, Alimentos Personalizados y Recetas
**Objetivo:** la experiencia diaria de registrar comida es más rápida y limpia que MyFitnessPal, 100% offline.

| ID | Historia / Tarea | Pri | Talla | Criterios de aceptación (DoD) |
| --- | --- | --- | --- | --- |
| **OM-101** | Construir `TodayView` + `MacroDashboardCard` (selector de fecha, arco SVG de calorías restantes/excedidas, 3 barras de macros, fibra y widget de agua `+250 ml`) | P0 | M | Responsive móvil-first + split 2 columnas en desktop (`>= 1024px`); `tabular-nums` en todas las cifras; estados vacío y exceso bien resueltos. |
| **OM-102** | Construir `MealSection` (`Breakfast`, `Lunch`, `Dinner`, `Snacks`) con edición rápida de gramos, borrado con `Deshacer` (5s) y `Copiar de ayer` | P0 | M | Añadir/editar/borrar actualiza totales en < 40 ms; `Copiar de ayer` duplica todos los ítems de esa franja con snapshots independientes. |
| **OM-103** | Construir `QuickAddSheet` (Bottom Sheet móvil / Modal `Cmd+K` desktop) con búsqueda instantánea FTS5, pestaña `Recientes/Favoritos` y porciones rápidas | P0 | M | Búsqueda local en < 15 ms; 1 toque añade alimento reciente con su ración habitual; navegación por teclado en desktop. |
| **OM-104** | Construir `FoodEditorModal` (crear/editar alimento propio por 100 g o por ración) y `RecipeBuilderModal` (recetas con N ingredientes y número de porciones) | P0 | M | Las recetas calculan automáticamente sus macros por 100 g y por ración, aparecen en búsqueda FTS5 y pueden editarse sin alterar registros históricos. |

---

## Sprint 2 — Escáner Gratuito de Códigos de Barras + Open Food Facts
**Objetivo:** escanear cualquier producto gratis, con caché local offline permanente.

| ID | Historia / Tarea | Pri | Talla | Criterios de aceptación (DoD) |
| --- | --- | --- | --- | --- |
| **OM-201** | Implementar cliente y normalizador `openFoodFacts.ts` (API v2 por barcode + búsqueda remota + validación Zod + sanity checks) + unit tests con fixtures reales | P0 | M | Maneja productos con kJ en vez de kcal, macros faltantes, valores corruptos y cancelación con `AbortController`. |
| **OM-202** | Implementar motor `barcodeScanner.ts` (`BarcodeDetector` nativo + fallback `@zxing/browser` sobre `getUserMedia`) con liberación estricta de cámara | P0 | L | Detecta EAN-13, EAN-8 y UPC-A en Chrome, Safari iOS y Firefox; apaga el stream de cámara al cerrar la vista (luz verde apagada). |
| **OM-203** | Construir `BarcodeScannerView` con marco visor, linterna opcional, entrada manual de EAN y tarjeta instantánea de confirmación con raciones | P0 | M | Consulta SQLite local primero (funciona offline en productos ya escaneados); si no existe en OFF, permite crear el alimento con el código ya pre-rellenado. |
| **OM-204** | Integrar búsqueda remota Open Food Facts dentro de `QuickAddSheet` (bajo demanda con debounce 350 ms y badge `Local` vs `Open Food Facts`) | P0 | S | Nunca bloquea los resultados locales; muestra aviso claro en modo sin conexión. |

---

## Sprint 3 — Motor de IA BYOK y Ollama (Foto + Lenguaje Natural)
**Objetivo:** el momento "WOW" que compite con Cal AI pero gratis, transparente, editable y privado.

| ID | Historia / Tarea | Pri | Talla | Criterios de aceptación (DoD) |
| --- | --- | --- | --- | --- |
| **OM-301** | Implementar `keyVault.ts` (aislado de SQLite, opción `sessionStorage` vs `localStorage`) y `imagePreprocess.ts` (redimensionado Canvas `<= 1024px` JPEG 0.8) | P0 | S | Las claves nunca se exportan en backups ni se loguean; fotos de 4 MB se reducen a `< 180 KB`. |
| **OM-302** | Implementar adaptadores de proveedores IA (`openaiCompat.ts` para OpenAI/OpenRouter/Ollama, `anthropic.ts`, `gemini.ts`) + parser Zod y verificación `4P+4C+9F` | P0 | L | Unit tests con respuestas mock válidas, JSON envuelto en markdown, respuestas truncadas y errores CORS/401/429 con mensajes claros. |
| **OM-303** | Construir `AiMealLoggerSheet` con entrada multimodal (foto/cámara/pegado + texto), pantalla de staging ingrediente por ingrediente y recálculo proporcional al cambiar gramos | P0 | L | Nunca guarda sin confirmación del usuario; muestra badges de confianza (`Alta/Media/Estimada`) y botón `Probar ejemplo IA (sin API key)` para la demo pública. |
| **OM-304** | Construir sección **IA (BYOK / Ollama)** en `SettingsView` con botón `Probar conexión` y guía instantánea de `OLLAMA_ORIGINS` | P0 | M | Verifica la clave o el endpoint de Ollama en 1 clic e indica exactamente qué comando ejecutar si hay error de CORS local. |

---

## Sprint 4 — Tendencias, Exportación/Importación Total y PWA Offline
**Objetivo:** propiedad real de los datos, visibilidad de progreso y experiencia instalable offline.

| ID | Historia / Tarea | Pri | Talla | Criterios de aceptación (DoD) |
| --- | --- | --- | --- | --- |
| **OM-401** | Implementar `exportImport.ts`: exportación **CSV** (diario), **JSON** completo con versión de esquema, descarga directa **`.sqlite`** e importación con vista previa y rollback en transacción | P0 | M | Test round-trip verifica que exportar → borrar DB → importar restaura exactamente el 100% de comidas, alimentos, recetas y métricas sin perder precisión ni filtrar API keys. |
| **OM-402** | Construir `TrendsView` (gráficos SVG ligeros de calorías 7/30/90d vs objetivo, media proteica y curva suavizada de peso corporal + registro de peso) | P1 | M | Cero librerías pesadas de charts; responsive y accesible con tooltips claros; funciona con 0, 1 o 90 días de datos. |
| **OM-403** | Construir pantalla de **Objetivos y Calculadora TDEE** + panel de **Privacidad & Red** en `SettingsView` | P1 | S | Permite editar calorías y macros en gramos o porcentajes (manteniendo suma consistente) y gestionar datos/demo en 1 clic. |
| **OM-404** | Configurar **PWA offline completa** (manifest, iconos maskable, precarga WASM/assets en Workbox) + `Dockerfile` y `docker-compose.yml` para `r/selfhosted` | P0 | M | `docker compose up` sirve la app con COOP/COEP en puerto configurable; modo avión tras primera carga abre y opera al 100% sobre datos locales. |

---

## Sprint 5 — QA Exhaustivo, Auditoría Privacidad y Lanzamiento Open Source
**Objetivo:** cero bugs en móvil/desktop, cero fugas de red y repositorio listo para acumular estrellas.

| ID | Historia / Tarea | Pri | Talla | Criterios de aceptación (DoD) |
| --- | --- | --- | --- | --- |
| **OM-501** | Suite Playwright E2E en Desktop (`1440×900`) y Mobile WebKit (`390×844`) cubriendo diario, búsqueda, barcode mock, IA staging mock, exportación/importación y modo offline | P0 | M | Todos los flujos críticos pasan en verde en CI (GitHub Actions) en Chromium y WebKit móvil. |
| **OM-502** | Auditoría de privacidad "Zero Telemetry", Lighthouse (`Perf >= 95`, `A11y >= 98`) y revisión de bundle size (`< 95 KB` gzip inicial) | P0 | S | Pestaña Network en modo local/offline = 0 peticiones externas; cero errores de consola ni warnings de hidratación/WASM. |
| **OM-503** | Preparar repo público profesional: `README.md` en inglés con GIF/vídeo demo de 20s, tabla comparativa, botón *Live Demo*, `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md` e issues etiquetados `good first issue` | P0 | M | Cualquier desarrollador entiende en 5 segundos qué hace, por qué existe, cómo probarlo y cómo levantarlo con Docker. |
| **OM-504** | Despliegue de demo pública estática (Cloudflare Pages / Vercel con COOP/COEP) + publicación coordinada en `Show HN`, `r/selfhosted`, `r/opensource` y X | P0 | S | Demo live con Modo Demo 1-clic activo y enlaces limpios al portfolio y GitHub. |

---

## Ideas Post-MVP (Backlog v2 — para la comunidad GitHub)
- **OM-601 (P2):** Sincronización cifrada E2EE opcional (WebDAV / S3 propio / Sync folder).
- **OM-602 (P2):** Seguimiento avanzado de micronutrientes (sodio, potasio, vitaminas) activable en ajustes.
- **OM-603 (P2):** Importador de CSV desde MyFitnessPal / Cronometer para facilitar la migración.
- **OM-604 (P2):** Wrapper nativo ligero (Capacitor / Tauri Mobile) para sincronización opcional con Apple Health / Health Connect.
