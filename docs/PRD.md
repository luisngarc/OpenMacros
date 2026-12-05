# PRD — OpenMacros (Local-First Nutrition & Macro Tracker)

## 1. Resumen ejecutivo y problema real

Registrar calorías y macronutrientes sigue siendo una experiencia frustrante por dos extremos rotos del mercado:

1. **Apps clásicas (MyFitnessPal, Lose It!):** saturadas de anuncios, cuentas obligatorias, venta de datos de salud y funciones básicas —como el **escáner de códigos de barras**— bloqueadas tras suscripciones de 10–20 €/mes.
2. **Apps nuevas de IA (Cal AI, SnapCalorie):** prometen registrar platos con una foto, pero cobran ~10 €/mes, ocultan cómo estiman los gramos (caja negra imprecisa) y envían fotos y hábitos de salud a servidores propietarios.

**OpenMacros** resuelve ambos problemas con una filosofía radicalmente simple: **privado por arquitectura, *local-first* en SQLite, gratuito para siempre y sin cuenta obligatoria.**

### Doble objetivo del proyecto
1. **Proyecto *open-source* de alto impacto en GitHub / `Show HN`:** gancho claro en una frase, demo interactiva instantánea en navegador/PWA y despliegue en 1 comando con Docker para `r/selfhosted`.
2. **Pieza flagship de portfolio (Upwork / clientes):** demuestra maestría en producto móvil/web, almacenamiento *offline-first* (SQLite WASM/OPFS), cámara y escaneo de códigos de barras, visión por IA multimodal con JSON estructurado y diseño editorial limpio.

---

## 2. Análisis competitivo — Dónde ganamos

| Aspecto | MyFitnessPal | Cal AI | Cronometer | **OpenMacros** |
| --- | --- | --- | --- | --- |
| **Escáner de códigos de barras** | De pago | Limitado / pago | Gratis (con anuncios) | **100% gratis (Open Food Facts + caché local)** |
| **Registro por foto / texto con IA** | No / limitado | 10 €/mes (caja negra) | No | **Opcional BYOK (OpenAI/Anthropic/Gemini) o Ollama local, 100% editable antes de guardar** |
| **Cuenta obligatoria y nube** | Sí | Sí | Sí | **No. Funciona offline desde el segundo 1** |
| **Propiedad de los datos** | Cerrada / exportación limitada | Cerrada | Parcial | **SQLite local + exportación CSV/JSON/SQLite en 1 clic** |
| **Anuncios / rastreadores** | Sí, agresivos | Sí / telemetría | Sí en plan gratis | **Cero anuncios, cero analíticas de terceros** |
| **Auto-alojable (*self-host*)** | No | No | No | **Sí (estático / Docker 1-liner)** |

---

## 3. Usuarios objetivo y casos de uso

### Persona A — Usuario fitness / gimnasio consciente de su privacidad
- **Perfil:** entrena 3–5 días/semana, controla proteína y calorías, odia los anuncios de MyFitnessPal y no quiere pagar 80 €/año por escanear un yogur.
- **Necesidad:** abrir la app, registrar el desayuno en < 8 segundos (escaneando o repitiendo una comida frecuente) y ver cuánto le falta de proteína hoy.

### Persona B — Desarrollador / entusiasta de `r/selfhosted` y `r/opensource`
- **Perfil:** ya usa Ollama o tiene API key de OpenAI/Anthropic; guarda sus datos en local y valora herramientas limpias sin *bloat*.
- **Necesidad:** probar la demo sin registrarse, desplegar su instancia con Docker o usarla como PWA, conectar su clave BYOK o Ollama local y exportar su histórico en JSON/SQLite cuando quiera.

### Persona C — Usuario que quiere rapidez con IA sin perder control
- **Perfil:** come fuera o cocina platos mixtos donde buscar 7 ingredientes uno a uno da pereza.
- **Necesidad:** hacer una foto al plato o dictar *"200 g de salmón a la plancha, boniato asado mediano y ensalada con aceite de oliva"*, revisar el desglose que propone la IA, corregir un peso si hace falta y guardar con un toque.

---

## 4. Flujos principales de usuario

### Flujo 1 — Registro en < 5 segundos (Búsqueda / Historial / Favoritos)
1. El usuario toca `+` en la barra inferior o junto a una comida (`Desayuno`, `Comida`, `Cena`, `Snacks`).
2. Aparece una hoja rápida con pestañas: `Recientes`, `Buscar`, `Escanear`, `IA (Foto/Texto)`, `Recetas`.
3. Toca un alimento reciente o busca en el catálogo local (FTS5 instantáneo) + Open Food Facts.
4. Ajusta gramos o ración (`100 g`, `1 unidad`, `1 cazo`) con botones rápidos y guarda. El anillo de calorías y las barras de macros se actualizan al instante.

### Flujo 2 — Escaneo gratuito de código de barras (Online + Offline)
1. El usuario abre el escáner (cámara trasera) y apunta al código EAN-13 / UPC-A.
2. Primero consulta la tabla local `foods` en SQLite (respuesta en < 10 ms si ya se escaneó antes, **incluso en modo avión**).
3. Si no está en local, consulta la API pública de **Open Food Facts**, normaliza los nutrientes por 100 g y guarda el producto en SQLite local para uso futuro offline.
4. Si el producto no existe en Open Food Facts, ofrece crear el alimento manual en 15 segundos (con opción de aportar foto/datos) y guardarlo localmente.

### Flujo 3 — Registro por foto o texto natural con IA (BYOK / Ollama)
1. El usuario elige `IA` → escribe una frase natural **o** sube/toma una foto del plato (opcionalmente añadiendo contexto: *"sin salsa, arroz integral"*).
2. La imagen se redimensiona en cliente (máx. 1024 px) y se envía directamente desde el navegador al proveedor configurado por el usuario (`OpenAI`, `Anthropic`, `Gemini`, `OpenRouter` o `Ollama` local). **Nunca pasa por servidores de OpenMacros.**
3. La IA devuelve un JSON estructurado validado con Zod con cada ingrediente detectado, gramos estimados, calorías, proteína, carbohidratos, grasas y nivel de confianza (`high / medium / low`).
4. **Regla de oro (Human-in-the-Loop):** nunca se guarda a ciegas. El usuario ve una tarjeta limpia y editable por ingrediente (puede ajustar gramos, borrar un ítem o editar macros) y pulsa `Añadir al registro`.

### Flujo 4 — Comidas frecuentes y Recetas caseras
1. El usuario crea una receta (ej. *"Porridge proteico"* = 60 g avena + 30 g whey + 200 ml leche + 1 plátano) con número de raciones.
2. Puede registrarla en 1 toque o copiar la comida completa de ayer (`Copiar desayuno de ayer`).

### Flujo 5 — Propiedad total de los datos (Backup y Exportación)
1. En `Ajustes → Datos`, el usuario puede:
   - Exportar registro diario a **CSV** (compatible con Excel/Google Sheets/pandas).
   - Exportar copia completa en **JSON** estructurado o **archivo `.sqlite` nativo**.
   - Restaurar una copia previa (con vista previa de registros y confirmación segura).
   - Cargar un **Modo Demo realista** (7 días de comidas + peso corporal) con 1 clic para evaluar la app o grabar capturas, y borrarlo limpiamente después.

---

## 5. Requisitos funcionales (RF)

| ID | Requisito | Prioridad |
| --- | --- | --- |
| **RF-01** | Diario nutricional por fecha con navegación rápida entre días, resumen de calorías restantes/consumidas y 3 macros principales (`Proteína`, `Carbohidratos`, `Grasas`) + `Fibra` opcional. | P0 |
| **RF-02** | Base de datos **SQLite local** persistente en navegador (OPFS + fallback IndexedDB) con cero dependencia de backend ni login. | P0 |
| **RF-03** | Escáner de códigos de barras (EAN-13, EAN-8, UPC-A, UPC-E) mediante cámara del dispositivo + consulta a **Open Food Facts API v2** y cacheo local automático. | P0 |
| **RF-04** | Búsqueda instantánea híbrida: alimentos locales/recientes (SQLite FTS5) + búsqueda remota bajo demanda en Open Food Facts con debounce y cancelación (`AbortController`). | P0 |
| **RF-05** | Creación y edición de alimentos personalizados (por 100 g o por ración) y **Recetas compuestas** reutilizables. | P0 |
| **RF-06** | Registro por **texto natural y/o foto** usando **BYOK** (OpenAI, Anthropic, Gemini, OpenRouter) o **Ollama local**, devolviendo JSON validado y editable ingrediente por ingrediente antes de guardar. | P0 |
| **RF-07** | Gestión de objetivos diarios (calorías + reparto de macros en gramos o porcentajes) con calculadora TDEE opcional (Mifflin-St Jeor) como ayuda inicial. | P0 |
| **RF-08** | Duplicar comidas (`Copiar de ayer` / mover entre franjas horarias) y accesos rápidos a favoritos/recientes. | P0 |
| **RF-09** | Exportación e importación en 1 clic: **CSV** (diario), **JSON** (backup completo) y **`.sqlite`** (base de datos cruda). | P0 |
| **RF-10** | Registro ligero de **peso corporal** y vista de **Tendencias (7 / 30 días)**: media diaria de calorías, adherencia proteica y curva suavizada de peso. | P1 |
| **RF-11** | **Modo Demo con datos precargados** (activable/desactivable desde bienvenida o ajustes) para que visitantes de GitHub/`Show HN` vean la app llena en 2 segundos. | P0 |
| **RF-12** | **PWA instalable 100% offline** (manifest, service worker, iconos, funcionamiento completo en modo avión para datos locales y alimentos cacheados). | P0 |
| **RF-13** | Seguimiento rápido de **agua (ml)** con botones de incremento personalizables (`+250 ml`, `+500 ml`). | P1 |
| **RF-14** | Interfaz bilingüe **EN / ES** (inglés por defecto para GitHub/`Show HN`, cambio instantáneo a español) y unidades métricas/imperiales (`g / oz`, `kg / lb`). | P1 |
| **RF-15** | Panel transparente de **Privacidad & Red**: muestra qué clave BYOK está guardada (localmente), permite borrarla en 1 clic y certifica 0 peticiones externas en modo offline. | P1 |

---

## 6. Requisitos no funcionales (RNF)

- **Privacidad estricta:** cero analíticas de terceros, cero cookies de seguimiento, cero servidores propios recibiendo datos de comidas o claves API. En modo offline, la pestaña `Network` debe mostrar **0 peticiones salientes**.
- **Velocidad percibida:** arranque interactivo `< 1.2 s`; añadir un alimento reciente `< 50 ms`; búsqueda local FTS5 `< 15 ms`; cambio de día sin parpadeo ni loaders.
- **Peso del bundle:** JS inicial `< 95 KB` gzip (cargando el escáner de cámara, gráficos y SQLite WASM de forma diferida / optimizada).
- **Accesibilidad:** contraste WCAG 2.1 AA en tema claro y oscuro, soporte completo de teclado en desktop, áreas táctiles `>= 44×44 px` en móvil y respeto a `prefers-reduced-motion`.
- **Seguridad BYOK:** las API keys nunca se registran en consola, nunca salen en exportaciones JSON/CSV/SQLite y se almacenan aisladas con aviso explícito del modelo de seguridad en navegador (y opción de "solo en memoria de sesión").

---

## 7. Alcance: MVP vs. v2

### En MVP (para lanzar en GitHub, `Show HN` y portfolio Upwork)
- Diario completo de calorías, proteína, carbos, grasas, fibra y agua.
- SQLite WASM local (OPFS + fallback) con exportación/importación CSV, JSON y `.sqlite`.
- Escáner de códigos de barras gratuito con cámara + Open Food Facts + caché offline.
- Alimentos personalizados, recetas y `Copiar comida de ayer`.
- Motor BYOK (OpenAI, Anthropic, Gemini, OpenRouter) + **Ollama local** para foto y texto con revisión editable antes de guardar.
- Calculadora TDEE inicial + vista de tendencias 7/30 días + registro de peso.
- PWA instalable, modo claro/oscuro, EN/ES, Modo Demo 1-clic y `Dockerfile` / `docker-compose.yml` para `r/selfhosted`.

### Fuera de MVP (v2 / roadmap comunitario)
- Sincronización cifrada *end-to-end* (E2EE) opcional vía WebDAV, S3 propio o iCloud/Syncthing.
- Micronutrientes avanzados (vitaminas/minerales completos tipo Cronometer).
- Integración con Apple Health / Health Connect mediante wrapper nativo (Capacitor/Tauri).
- Reconocimiento por voz directo en local (Whisper WASM) y planificación semanal de menús.
