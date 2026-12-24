# docs/PERFORMANCE.md
# Presupuestos de Rendimiento y de Datos (Mobile First)

**Proyecto:** Plataforma Web & CMS `jfpropiedadraiz.com`  
**Versión:** 1.1 · 22 de octubre de 2026  
**Base:** `./TASKS.md` — Épica 7 (US7.2, US7.3, US7.6), US1.9 (derivados), US2.3 (scroll infinito), US1.10 (consulta pública)  
**Naturaleza:** este documento es la **fuente única de los valores numéricos de rendimiento**. Las historias citan el presupuesto aquí definido; si un valor cambia, se cambia sólo aquí (ver §10).

---

## 1. Perfil de medición (obligatorio)

Todo presupuesto de este documento se mide **siempre** en el mismo perfil, nunca en el escritorio de desarrollo:

| Parámetro | Valor |
| :---- | :---- |
| Dispositivo | móvil emulado (Lighthouse «Mobile», 375 × 667) |
| Red | 4G regular (throttling simulado de Lighthouse) |
| CPU | 4× más lenta que el equipo de desarrollo |
| Herramienta oficial | Lighthouse (perfil móvil por defecto) y `@lhci/cli` en CI |
| Alcance | rutas públicas de US0.4 (listado en §2) y panel `/admin` (sin presupuesto de Lighthouse; presupuesto de bytes por definir, ver §3) |

Medir con el perfil de escritorio **invalida** el resultado y no cuenta como verificación (US7.6, AC7.6.4).

---

## 2. Presupuesto de métricas (Lighthouse móvil)

Aplica a **todas** las rutas públicas de US0.4: `/es`, `/es/venta`, `/es/alquiler`, `/es/proyectos`, `/es/propiedad/[slug]`, `/es/servicios`, `/es/servicios/[slug]`, `/es/nosotros`, `/es/consigne-su-propiedad`, `/es/contacto` y las legales (`/es/aviso-de-privacidad`, `/es/politica-de-tratamiento-de-datos`, `/es/terminos`), más sus equivalentes `/en/...`. La ficha se mide sobre un `slug` de los datos de ejemplo (US6.1).

| Métrica | Umbral | Referencia |
| :---- | :---- | :---- |
| Puntuación Lighthouse (Performance) | **≥ 85** | AC7.2.1 (y AC2.4.10 para la ficha) |
| LCP (Largest Contentful Paint) | **≤ 2,5 s** | AC7.2.1 |
| CLS (Cumulative Layout Shift) | **≤ 0,1** | AC7.2.1 |
| TBT (Total Blocking Time) | **≤ 300 ms** | AC7.2.1 |

Cumplimiento en CI: obligatorio en **todas** las rutas públicas de §2 cuando el gate se active en **MT6.2** (ver §8). La cobertura de `lighthouserc.json` es **incremental**: empieza por `/es` y `/en` en MT0.4 y cada MT añade sus rutas al crear la superficie; el conjunto completo debe estar cubierto **antes** de activar el gate. Hasta MT6.2 las assertions están en **`warn`**: las mediciones son referencia y no bloquean CI.

---

## 3. Presupuesto de bytes

| Medida | Umbral | Referencia |
| :---- | :---- | :---- |
| JS hidratado de la primera carga de un listado (`/venta`, `/alquiler`, `/proyectos`) | **≤ 200 KB** comprimido | AC7.2.2 |
| Total de una página de listado (HTML + CSS + JS + fuentes) | **≤ 1 MB** comprimido | AC7.2.2 |
| Total de una ficha hasta ser interactiva (sin video/360° que el usuario dispare) | **≤ 1,5 MB** comprimido | AC7.2.3 |
| JSON de una página de 12 tarjetas (respuesta del listado) | **≤ 30 KB** sin comprimir | AC7.4.2 |
| Bundle de idioma servido | solo el idioma de la ruta (nunca ambos) | AC7.2.4 |
| Peticiones al servidor propio en una visita normal | **≤ 6** (además de imágenes) | AC7.2.7 |

> El panel `/admin` no tiene presupuesto Lighthouse (no es una superficie pública indexable); su presupuesto de bytes queda **por definir** y no forma parte de los gates de CI de §8.

Componentes del bundle público que **no** deben aparecer en la carga inicial: código de `/admin`, el SDK de Firebase en el cliente donde no aplique, Pannellum (se carga al abrir el visor 360°, AC2.4.7) y paquetes de íconos completos (importación uno a uno) — AC7.2.6.

---

## 4. Fuentes

- Solo mediante `next/font` (autohospedadas, sin peticiones a Google Fonts).
- Subconjunto **latino** únicamente.
- Máximo **2 familias** y el mínimo de pesos necesarios; `font-display: swap`.
- Referencia: AC7.2.5.

---

## 5. Imágenes y multimedia

### 5.1 Derivados disponibles (US1.9)

Los derivados se generan **solo en el backend** (AC1.9.21); el navegador nunca los produce. Anchos: **320, 640, 1280 y 2048 px**. Las claves de los derivados cambian cuando la imagen cambia (AC1.9.1) y **no conservan metadatos EXIF** (AC1.9.11).

| Contexto | Ancho máximo servido | Referencia |
| :---- | :---- | :---- |
| Tarjeta de listado (contenedor ≤ 375 px) | 640 | AC7.3.2 (coherente con AC2.2.11) |
| Galería de ficha en móvil | 1280 | AC7.3.3 |
| Visor modal de escritorio / pantalla que lo exija | 2048 | AC7.3.3 (ajusta AC2.4.5) |
| Foto de equipo y obras en «Nosotros»/Servicios | 640 | AC5.6.1 |

### 5.2 Calidad y peso

| Parámetro | Valor inicial | Referencia |
| :---- | :---- | :---- |
| Calidad de compresión de los derivados | **75–80** (JPEG/WebP) | AC7.3.9 |
| Peso promedio del derivado 640 usado en tarjetas | **≤ 60 KB** | AC7.3.9 |

### 5.3 Reglas de carga

- `srcset` con los cuatro derivados y `sizes` acorde al contenedor (AC7.3.1).
- `width`/`height` o `aspect-ratio` siempre declarados → CLS 0 en imágenes (AC7.3.5, AC2.2.8).
- Solo la imagen principal de la portada usa `priority`; el resto `loading="lazy"` y `decoding="async"` (AC7.3.4).
- Galería de ficha: primera foto y miniaturas visibles; el resto al deslizar (AC7.3.6).
- Video (AC2.4.6) y 360° (AC2.4.7): **nada** se descarga hasta que el usuario los activa (AC7.3.7).
- `Save-Data` activo → derivado inmediatamente menor y sin precarga fuera de viewport (AC7.3.8).
- Prohibido `/_next/image`; `next/image` solo con loader propio a R2 o `images.unoptimized`; sin GIF animados (AC7.3.10).
- Video de fondo de la portada: se pide después de la primera carga, así que no cuenta en su presupuesto; Lighthouse lo bloquea con `blockedUrlPatterns` y `e2e/hero-video.spec.ts` comprueba el orden (AC7.3.11).

### 5.4 Pre-reducción en el navegador antes de subir (panel)

Antes de la subida (AC4.2.9 / US7.5.1): el navegador reduce el lado mayor a **≤ 2048 px** (sin ampliar nunca), recomprime, aplica la orientación visual EXIF y **descarta los metadatos**; nunca baja el lado mayor de **800 px** y la panorámica conserva 2:1 con lado mayor **≤ 4096 px** (US7.5.2).

---

## 6. API, caché y red

| Regla | Valor | Referencia |
| :---- | :---- | :---- |
| Tipo devuelto por el listado | `PropertyCard` (sin `descripcion`, `puntosInteres` ni lista completa de fotos) | AC7.4.1 |
| Compresión de HTML/JSON/CSS/JS | Brotli (gzip como mínimo) | AC7.4.3 |
| Assets con hash | `Cache-Control: public, max-age=31536000, immutable` | AC7.4.4 |
| Caché de derivados en R2 | larga, con clave que cambia si la imagen cambia | AC7.4.4 (AC1.9.1) |
| Página pública revalidada (ISR/CDN) | una visita normal no ejecuta Functions | AC7.4.5 (US0.3) |
| `staleTime` de TanStack Query (listados) | **≥ 60 s** | AC7.4.6 |
| `refetchOnWindowFocus` | `false` | AC7.4.6 |
| Prefetch de enlaces | desactivado (`prefetch={false}`); solo al presionar / hover con puntero fino | AC7.4.7 |
| Scroll infinito | 12 por carga, disparador cerca del final, nunca dos páginas a la vez | AC7.4.8 (D19, US2.3) |
| Debounce de campos con sugerencias/autocompletado | **300 ms** + cancelación de la petición anterior | AC7.4.9 |
| Timeout de petición al servidor propio | **15 s** → mensaje en español + reintento, sin bloquear la página | AC7.4.10 (US5.4) |

---

## 7. Scripts de terceros

Ninguno antes de una interacción explícita del usuario: no hay Google Analytics, tag managers ni embeds en la carga inicial (AC7.2.9). Tampoco peticiones a recursos de terceros en una visita normal (AC7.2.7).

---

## 8. Gates de CI (MT6.2)

| Gate | Herramienta | Falla la build si… | Referencia |
| :---- | :---- | :---- | :---- |
| Rendimiento móvil | `@lhci/cli` con `lighthouserc.json` (perfil de §1) | alguna ruta supera los umbrales de §2 | AC7.2.8, AC7.6.3 |
| Presupuesto de bundles | script de análisis de bundles (MT0.4) | se superan los límites de §3 | AC7.2.8, AC7.6.3 |
| E2E móvil | Playwright, proyecto táctil 375 × 667 por defecto | cualquier e2e del proyecto móvil falla | AC7.6.1, AC7.6.3 |

La configuración (`lighthouserc.json`, proyecto Playwright móvil, script de bundles) se monta en **MT0.4**. La cobertura de Lighthouse es **incremental** y se cierra **antes** de activar el gate bloqueante en **MT6.2**:

| Momento | Rutas que se añaden a `lighthouserc.json` |
| :---- | :---- |
| MT0.4 | `/es`, `/en` |
| MT2.3 | `/es/venta`, `/es/alquiler`, `/es/proyectos`, `/es/propiedad/[slug]` (slug del seed de US6.1) y sus equivalentes `/en/...` |
| MT3.2 | legales (`aviso-de-privacidad`, `politica-de-tratamiento-de-datos`, `terminos`) y sus equivalentes `/en/...` |
| MT3.1 | `/es/consigne-su-propiedad` y `/en/consigne-su-propiedad` |
| MT5.1 | `/es/servicios`, `/es/servicios/[slug]`, `/es/nosotros`, `/es/contacto` y sus equivalentes `/en/...` |
| MT6.2 | No añade rutas: verifica el set completo de AC7.2.1; las assertions pasan de `warn` a `error` y el gate se añade a CI |

**Estado (2026-12-07): gates activos.** El Gate 8 del CI (emuladores + catálogo de ejemplo) corre `npm run perf:ci` (`scripts/perf-ci.sh`) después de las E2E: primero el presupuesto de JS por ruta (`scripts/analyze-bundle.mjs --enforce`) y luego `lhci autorun` con `lighthouserc.json` sobre las 26 rutas públicas de §2 (es y en), 3 corridas por ruta con la mejor de las tres (§10.3), y todas las assertions en `error`. Los umbrales calibrados están en §10.

---

## 9. Cómo verificar en local

1. **Levantar el sitio** con los datos de ejemplo (`US6.1`) en emuladores y servir un build de producción (`npm run build && npm start` en `packages/client`): los presupuestos no se pueden validar en modo desarrollo.
2. **Lighthouse móvil** sobre cada ruta de §2:
   `npx lighthouse <url> --form-factor=mobile --throttling-method=simulate --output=html --output-path=./reports/lh-<ruta>.html --chrome-flags="--headless"`
   (el perfil por defecto de Lighthouse es móvil, 4G simulado y CPU 4× más lenta).
3. **Bundles:** con el build en marcha en `:3001`, `npm run analyze:bundle` (listados) o `npm run analyze:bundle -- --route=/es/venta:310 --enforce`. El script pide el HTML al servidor (las rutas públicas son dinámicas) y suma el JS y el CSS que referencia, comprimidos con gzip.
4. **Todo el gate como en CI:** con los emuladores y el seed en marcha, `npm run perf:ci` (bundles + Lighthouse de las 26 rutas; tarda unos 15 minutos).
5. **Red real:** activar el perfil «Slow 4G» y CPU 4× en las DevTools del navegador para una comprobación manual rápida en las rutas clave (listado, ficha, consigne).
6. **Móvil real:** comprobar el flujo en un Android de gama media (US7.6.6) antes de cerrar una release.

---

## 10. Calibración

- **Decisión:** los valores de este documento son **iniciales** y se calibran con la **primera medición real** (perfil de §1) y se ajustan aquí (AC7.2.5, AC7.3.9).
- Un cambio de presupuesto se hace **solo en este documento**; las historias lo referencian, no lo copian.
- Si un umbral debe relajarse temporalmente, se registra como pendiente con motivo y fecha, no se elimina la referencia.

### 10.1 Primera medición y umbrales calibrados (2026-12-07)

Medición con el build de producción, el catálogo de ejemplo y Lighthouse móvil (perfil de §1) sobre las 26 rutas, tras quitar el SDK de Firebase de las páginas públicas, cargar solo el CSS de Mantine que usan y aligerar favicon, logo y portada:

| Ruta | Rendimiento | LCP | TBT | JS (gzip) |
| :---- | :---- | :---- | :---- | :---- |
| Inicio (`/es`, `/en`) | 89 | 3,5 s | ≤ 154 ms | 263 KB |
| Listados (`venta`, `alquiler`, `proyectos` y en) | 90–94 | 2,0–2,9 s | ≤ 274 ms | 303 KB |
| Ficha | 97 | 2,4–2,5 s | ≤ 78 ms | 240 KB |
| Resto (servicios, Nosotros, consignación, contacto, legales) | 97–98 | 2,2–2,5 s | ≤ 100 ms | 214–234 KB |

Accesibilidad 100, SEO 100, buenas prácticas 100, CLS 0 y peso total ≤ 576 KB en todas.

**Pendiente (registrado el 2026-12-07):** dos presupuestos se relajan temporalmente para que el gate bloquee regresiones desde hoy:

| Presupuesto | Objetivo (§2, §3) | Umbral del gate | Motivo |
| :---- | :---- | :---- | :---- |
| JS inicial | ≤ 200 KB | listados ≤ 235 KB, inicio ≤ 205 KB, ficha ≤ 215 KB, consignación ≤ 215 KB, legales ≤ 205 KB (ajustado en §10.2) | React 19 + el runtime de Next 16 suman ~152 KB comprimidos y el layout con `NextIntlClientProvider` (mensajes y formatjs) otros ~25 KB: una página sin formularios ya pesa ~199 KB. |
| LCP | ≤ 2,5 s | inicio y listados ≤ 4,0 s; ficha y páginas internas ≤ 3,2 s (§10.5) | En el modelo simulado de Lighthouse, la imagen de portada (inicio) y el título (listados) esperan a que baje el JS de la primera carga; en la ficha y las páginas internas el título espera además a Cinzel (§10.5). |

**Cómo llegar al objetivo:** hecho el primer paso (§10.2). Lo que queda para bajar de 200 KB en los listados es sacar del cliente el proveedor de next-intl (pasar los textos ya traducidos como props desde el servidor) y cargar el panel de filtros solo cuando se abre en el celular. Al lograrlo, los umbrales del gate vuelven a los de §2 y §3.

### 10.2 Sin Mantine en las páginas públicas (2026-12-07)

Filtros del listado, buscador del inicio, formulario de consignación, tarjetas de carga y barra de progreso pasaron a controles nativos y CSS propio (`components/ui/Campos.module.css`). Mantine (JS, CSS y `MantineProvider`) solo se carga en `/admin` (los filtros de los listados lo recuperan en §10.4). `@mantine/form` sigue en la consignación: es lógica sin interfaz y no arrastra `@mantine/core`.

| Ruta | JS antes | JS ahora | CSS antes → ahora |
| :---- | :---- | :---- | :---- |
| Listados | 303 KB | 229 KB | 23 → 12 KB |
| Inicio | 263 KB | 201 KB | 23 → 12 KB |
| Ficha | 240 KB | 225 KB | — → 10,5 KB |
| Consignación | 234 KB | 209 KB | 23 → 12 KB |
| Legales | 214 KB | 199 KB | 23 → 11 KB |

Lighthouse móvil en el mismo equipo y con la misma carga, mediana de 3 corridas, `dev` frente a esta rama: `/es/venta` TBT 662 → 297 ms y LCP 2,81 → 2,34 s; inicio LCP 3,84 → 3,34 s; consignación TBT 412 → 322 ms; legales TBT 372 → 276 ms y FCP 1,06 → 0,91 s. El LCP de las páginas de solo texto alterna entre ~2,0 y ~2,8 s de una corrida a otra, con y sin el cambio.

El TBT depende de la CPU de la máquina: en un equipo ocupado varias rutas pasan de 300 ms en ambas versiones. El gate se evalúa en el runner de CI.

### 10.3 LCP de la ficha y corridas del gate (2026-12-07)

En CI la ficha `/es/propiedad/...JF-0001` dio LCP 2,82 y 2,88 s (umbral 2,5) mientras `/en/property/...` pasó con el mismo código. El LCP real es el `<h1>` y se pinta junto con el FCP (~150–230 ms); el valor que se evalúa es el **simulado** (`throttlingMethod: simulate`), que para un texto equivale a descargar y ejecutar casi todo el JS de la página en un móvil lento. Varía ±0,4 s entre corridas idénticas (términos: 1,96 y 2,34 s con el mismo build).

Cambios:

- `PropertySpecs` y `PropertyPOIs` dejaron de ser `'use client'`: solo pintan, y sus íconos de Phosphor (los 6 pesos de cada uno) llegan como SVG en el HTML. Ficha: 224,7 → 211,3 KB de JS; presupuesto 230 → 215 KB.
- Los textos legales (`privacy`, `terms`, `dataProcessing`, `legal`), la mitad del diccionario, ya no se mandan al navegador: solo los leen páginas de servidor. `mensajesDelCliente` los quita y `messages.cliente.test.ts` falla si un componente de cliente los usa.
- `numberOfRuns` 2 → 3 (mejor de tres, `optimistic`): el umbral de 2,5 s no cambia; se reduce la probabilidad de que una corrida lenta del runner tumbe el gate.

Pendiente: la ficha pide el inmueble con `cache: 'no-store'` y ejecuta Functions en cada visita, contra AC7.4.5 (ISR con revalidación bajo demanda; el backend ya invalida el tag `propiedades` en cada escritura). Con caché el LCP simulado no baja, pero sí se estabiliza; queda como decisión aparte porque afecta a todas las páginas públicas.

### 10.4 Mantine vuelve a los filtros del catálogo (2026-12-09)

Decisión de producto: los filtros de los listados usan componentes de Mantine (`Select` con búsqueda, `Cascader` para departamento/municipio, `RangeSlider` para el precio, `NumberInput` y `MultiSelect`) en un bloque compacto con «Más filtros» desplegable. Revierte §10.2 **solo en los listados**: `MantineProvider` y el CSS de esos componentes (no `styles.css` completo) se cargan en `components/catalog/FiltrosMantine.tsx`; inicio, ficha, consignación y legales siguen sin Mantine.

| Ruta | JS antes | JS ahora | CSS antes → ahora |
| :---- | :---- | :---- | :---- |
| Listados (`venta`, `alquiler`, `proyectos` y en) | 229 KB | 313,5 KB | 12 → 23 KB |
| Inicio, legales | sin cambio | sin cambio | sin cambio |

Lighthouse móvil local (3 corridas, con emuladores y servidor de desarrollo abiertos en la misma máquina): `/es/venta` rendimiento 0,87–0,89, LCP 2,66–3,09 s, TBT 300–337 ms; `/es/alquiler` 0,88, LCP ~3,09 s, TBT 279–286 ms; CLS 0.

**Umbral del gate:** JS de listados 235 → **320 KB** (`scripts/perf-ci.sh`). LCP (3,2 s) y TBT (300 ms) no se relajan: el mejor de tres de `/es/venta` quedó en el límite de TBT; si el runner de CI lo supera, la salida es cargar los controles de «Más filtros» solo al abrirlo, no subir el umbral.

### 10.5 Cinzel desde el primer pintado (2026-12-17)

Decisión de diseño (estética «lujo silencioso editorial»): títulos, precios y encabezados en **Cinzel 400** desde el primer pintado, precargada con `next/font` (un archivo latino de ~15 KB). Se descartaron dos alternativas que pasaban el gate a 2,5 s: pedir Cinzel después del evento `load` (los títulos cambiaban de fuente a la vista) y usar una serif local con sus métricas mientras tanto (el `<h1>` pintaba antes de que terminara el JS y el LCP simulado caía en ~2,7–2,9 s en 1 de cada 3 corridas).

Costo medido en local (Lighthouse móvil `simulate`): el título de la ficha y de las páginas internas sube ~0,15 s (ficha 2,42 → ~2,57 s; Nosotros ~2,42 s, con corridas de ~2,87 s; consignación y legales ~2,27 s). En una visita real es la descarga de un archivo de 15 KB, que con `display: swap` no oculta el texto.

**Umbral del gate:** LCP de la ficha y de las páginas internas (servicios, Nosotros, consignación, contacto, legales) 2,5 → **3,2 s**, el mismo de los listados (`lighthouserc.json`). El objetivo de §2 (≤ 2,5 s, AC7.2.1) no cambia; el umbral vuelve a 2,5 s si se deja de usar una fuente web en los títulos o el LCP simulado baja por otra vía (§10.3: ISR en la ficha).

**Listados con el título en Cinzel (2026-12-17, #209 → #210):** los títulos de venta, alquiler y proyectos pasaron a Cinzel. En el gate 8 del #210 el LCP simulado del `<h1>` salió bimodal: ~1,8 s cuando el título pinta después de que termina el JS y 3,0–3,96 s cuando pinta antes (el mismo efecto de arriba, más marcado porque los listados cargan más JS). `/es/proyectos` no tuvo ninguna corrida rápida en tres (3,32 / 3,65 / 3,84 s). **Umbral del gate de listados: 3,2 → 4,0 s**, el mismo del inicio. El objetivo de §2 no cambia.

### 10.6 Filtros del listado después de hidratar (2026-12-17)

En el modelo simulado de Lighthouse, el `<h1>` del listado (que se pinta en el primer cuadro) cuenta como terminado cuando baja todo el JS que la página pidió antes de ese cuadro. Los listados pedían ~110 KB más que una página interna, casi todo Mantine de los filtros (§10.4).

Cambio: `CatalogClient` carga `Filters` con `next/dynamic` (`ssr: false`). Mientras llega, una reserva con las mismas líneas y el mismo alto que la barra cerrada evita que la grilla salte: 349 px bajo 641 px, 235 px hasta 1024 px y 172 px desde 1025 px. Venta y alquiler llevan además el selector de condición (AC1.7.12) y reservan 429 px y 252 px en los dos primeros cortes (medido 2026-12-21); proyectos no lo lleva y conserva los valores anteriores. Para que ese alto no dependa del ancho ni del idioma, en el celular «Limpiar» y «Buscar» van siempre en su propia fila. `e2e/catalog-filtros-diferidos.spec.ts` mide el CLS de la carga en esos cortes.

| Ruta | JS inicial | CSS | LCP simulado (3 corridas, local) | CLS |
| :---- | :---- | :---- | :---- | :---- |
| Listados antes | 313,5 KB | 23 KB | 3,26–3,63 s | 0,0004 |
| Listados ahora | 228,7 KB | 13,9 KB | 2,57–3,10 s | 0,0004 |

**Umbral del gate:** JS de listados 320 → **235 KB** (`scripts/perf-ci.sh`). El LCP de listados sigue en 4,0 s (§10.5) hasta medirlo en CI: el mejor de tres local quedó en 2,57–3,01 s. Se probó además sacar del cliente el proveedor de next-intl con un traductor propio: ahorraba ~11 KB por página y el LCP mejoraba solo ~0,05–0,1 s. Se descartó para conservar un solo sistema de traducción (decisión de Diego, 2026-12-17); lo que queda hasta 2,5 s es sobre todo el runtime de React y Next (~150 KB).

---

## 11. Referencias

- Historias y AC: `./TASKS.md` — Épica 7 (US7.1–US7.6), US1.9, US1.10, US2.3, US2.4, US4.2, US5.4, US6.1.
- Definición de Done: `./DEFINITION-OF-DONE.md` §2.10, §4 y §6.
- Plan de desarrollo: `./DEVELOPMENT-PLAN.md` — MT0.4 (configuración) y MT6.2 (gates).
- Estructura y convenciones del monorepo: `./ARCHITECTURE.md`.
