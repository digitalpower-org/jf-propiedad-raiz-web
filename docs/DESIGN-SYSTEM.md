# JF Propiedad Raíz: Sistema de diseño (DESIGN-SYSTEM)

> **Documento vinculante.** Describe el sitio tal como está construido (estandarizado el 2026-12-17) y es la referencia obligatoria para todo cambio visual futuro: páginas nuevas, componentes, el panel `/admin` y ajustes a lo existente. Si algo nuevo no encaja en estas reglas, primero se actualiza este documento (y `globals.css`, si hace falta un token), y después se construye. Las reglas marcadas con ✔ las verifica la prueba `packages/client/src/lib/estilos-estandar.test.ts` (gate 4).

## 1. Dirección: lujo silencioso editorial

Pedido de Diego (2026-12-16): una inmobiliaria del sur del Valle de Aburrá con la estética de una revista de arquitectura. La autoridad nace de la contención:

- **Fondo crema y líneas finas** en vez de cajas, sombras y bordes gruesos. El aire separa; la línea de 1 px ordena.
- **Ángulos rectos** en todo: tarjetas, botones, campos, buscador, modales, insignias.
- **Dos voces tipográficas:** Cinzel (serif editorial) para lo que se lee como titular o cifra; Plus Jakarta Sans para todo lo demás, con metadatos en mayúsculas espaciadas.
- **Verde profundo y oro metálico del logo**, el oro siempre escaso: líneas finas, insignias y el CTA del pie.
- **El inmueble es el protagonista:** fotografía luminosa y honesta, sin adornos alrededor.

## 2. Relación con TASKS.md (vinculante)

Esta tabla armoniza el diseño con las decisiones cerradas de TASKS. El diseño nunca debe pedir lo que la columna de la derecha prohíbe:

| Tema | Regla vinculante de TASKS |
|---|---|
| Estructura de la portada | Orden cerrado: hero con accesos directos a Venta y Alquiler (Proyectos solo en el menú y el footer), franja «Destacadas», vista previa de servicios con CTA hacia `/contacto`, bloque «Nosotros» y, como última sección, los logos de empresas aliadas si hay al menos una (AC2.6.1, AC2.6.2, AC2.6.6). |
| Contenido prohibido en portada | Sin mapa, sin estadísticas inventadas, sin testimonios ni carrusel con librería externa (AC2.6.7). |
| Mapa | No hay mapa incrustado en la ficha ni en ninguna otra página (AC2.4.11). La ficha solo enlaza a Google Maps con la fila «Ver en el mapa» (AC2.4.12). |
| Formularios | El formulario de consignación (`/consigne-su-propiedad`, US3.1) es el único del sitio. La ficha solo lleva su botón de WhatsApp (US2.5, AC2.5.5) y `/contacto` no tiene formulario (AC5.2.3). |
| Teléfonos y direcciones | Sin literales en el código (T2, AC5.2.3). WhatsApp desde `NEXT_PUBLIC_WHATSAPP_NUMBER` (AC2.5.3), datos del pie y de las páginas legales desde `messages/es.json` y `messages/en.json` (desvío de AC5.2.1, que pedía `NEXT_PUBLIC_CONTACT_*`) y redes en `src/lib/redes-sociales.ts`, enlaces con `buildWhatsAppUrl` (T3). |
| Buscador | Sin campo de zona ni sector (D24) y sin control de orden (AC2.2.13). Ubicación como departamento y municipio juntos (D9); orden fijo, destacados primero (AC2.2.7). |
| Fuera de alcance v1 | Mapa interactivo, páginas por municipio o barrio, filtro de sector, blog, testimonios, cifras de confianza, asesores en portada y formulario dentro de la ficha. |
| Fuentes | Solo `next/font`, subconjunto latino, máximo 2 familias y `font-display: swap` (PERFORMANCE §4, AC7.2.5). Decididas: Cinzel 400 y Plus Jakarta Sans. |
| Estilos | Nunca Tailwind. Solo CSS Modules, también para personalizar Mantine (`:global(.mantine-…)` dentro de un módulo o `admin/admin-editorial.css`). Nada de estilos en línea salvo valores calculados en tiempo de ejecución. |

## 3. Principios del sector inmobiliario

Gobiernan las decisiones por encima del gusto, sin contradecir un AC:

1. **La búsqueda es la protagonista.** El buscador va dentro del hero, sobre el pliegue, en móvil y escritorio.
2. **Confianza antes que espectáculo.** La construyen el contenido real de `/nosotros`, los datos de contacto siempre visibles y fotografía honesta.
3. **Siempre una vía de contacto a la vista.** WhatsApp en el menú (escritorio), botón fijo (móvil) y CTA del pie.
4. **Móvil primero.** Área táctil mínima de 44 px (`--alto-control`), filtros operables con el pulgar, menú colapsable.
5. **Restricción como lujo.** Dos familias, paleta corta, espaciado consistente y generoso. La calidad viene de la disciplina, no de efectos.
6. **Fotografía como contenido principal.** Luz natural, verticales corregidas, sin filtros.
7. **Autoridad local sin páginas de zona** (D24): `/nosotros`, servicios y SEO técnico.
8. **Interacciones sutiles.** Transiciones de 0,2–0,3 s en color, borde, opacidad o transformación; nunca animaciones que distraigan. Todo movimiento respeta `prefers-reduced-motion`.
9. **Legible para buscadores y asistentes de IA.** Un `h1` por página, jerarquía `h2`/`h3` limpia, datos estructurados y carga rápida.

## 4. Tokens

Viven en `packages/client/src/app/globals.css` y son la única fuente de valores. ✔ Fuera de `globals.css` no se escriben colores, espaciados de letra, familias, tamaños de fuente ni radios literales.

### 4.1 Color

| Token | Valor | Uso |
|---|---|---|
| `--color-crema` | `#f9f8f6` | Fondo de todas las páginas, navbar, menú móvil y panel. |
| `--color-linea` | `#e5e0d8` | Líneas finas de 1 px: separadores, bordes de campos y tarjetas. |
| `--color-tinta` | `#111611` | Texto principal y títulos. |
| `--color-grafito` | `#4d4d4d` | Texto secundario, rótulos y metadatos (AA sobre crema y blanco). |
| `--color-piedra` | `#999999` | Íconos decorativos apagados y bordes punteados de zonas de carga. Nunca texto. |
| `--color-blanco-puro` | `#ffffff` | Campos de formulario, texto sobre verde u oscuro. |
| `--color-negro` | `#000000` | Fondo de visores a pantalla completa (galería, video, 360°). |
| `--color-verde-bosque` | `#0e5435` | Acción primaria: botones, enlaces, estado activo. |
| `--color-verde-profundo` | `#035028` | Hover de botones verdes. |
| `--color-verde-hoja` | `#0a9353` | Apoyo puntual; no para texto pequeño. |
| `--color-bruma-verde` | `#e4f1e9` | Fondo de mensajes de éxito. |
| `--color-arena-suave` | `#efefe6` | Esqueletos de carga, avisos y fondos de imagen ausente. |
| `--color-piedra-clara` | `#ddddd1` | Fondo de imagen mientras carga. |
| `--color-ceniza` | `#d3d3d3` | Botón deshabilitado. |
| `--color-oro-profundo` | `#935a0c` | Línea dorada fina (títulos, menú activo, entradillas). |
| `--color-oro-medio` | `#d3a247` | Acentos planos de oro (barra de progreso). |
| `--color-amarillo-sol` | `#f2cf76` | Respaldo plano de las insignias y el CTA dorados; foco sobre fondos oscuros. |
| `--color-oro-claro` | `#f8e2a2` | Títulos de columna del pie (sobre esmeralda). |
| `--color-error` | `#b3261e` | Errores de validación y de carga. |
| `--gradiente-oro` | metálico | Insignia «Destacada», CTA de WhatsApp del pie, número del 404. Solo fondos o texto recortado de gran tamaño. |
| `--gradiente-esmeralda` / `--gradiente-esmeralda-brillo` | metálico | Fondo del pie, insignia «Nuevo», botón fijo de WhatsApp. |
| `--velo-hero` | degradado | Velo oscuro con toque verde sobre la foto o el video del hero. |
| `--velo-menu` | negro al 50 % | Velo sobre la página detrás del menú móvil. |
| `--brillo-carga` | blanco al 55 % | Destello de los bloques de carga. |

Transparencias: solo velos negros o blancos (`rgb(0 0 0 / x)`, `rgb(255 255 255 / x)`) sobre fotos, videos y el pie. Para un tinte de color se usa `color-mix(in srgb, var(--token) N%, transparent)`. ✔

Copias fuera de `globals.css`, solo donde no se pueden leer variables CSS: `app/manifest.ts` (✔ la prueba exige que coincida), la paleta de Mantine en `lib/mantine-tema.ts` y el lienzo que procesa las fotos (`lib/admin-fotos.ts`).

El sitio es solo claro: `color-scheme: only light` (etiqueta y CSS) pide al navegador no recolorear la página en modo oscuro (AC7.1.10).

### 4.2 Tipografía

Dos familias por `next/font` (latino, `swap`). ✔ `font-family` solo admite `var(--font-editorial)`, `var(--font-regola)` o `inherit`.

- **Cinzel 400** (`--font-editorial`, precargada desde el primer pintado; costo de LCP en `PERFORMANCE.md` §10.5): títulos de página, de sección y de bloque, nombre «JF Propiedad Raíz» (navbar y pie), títulos y precios de inmuebles, precio de la ficha, número del 404, nombres del equipo y títulos de modales del panel. Siempre peso 400 y `--tracking-editorial` (0,02 em).
- **Plus Jakarta Sans** (`--font-regola`): cuerpo, campos, navegación, botones, rótulos.

| Token | Valor | Uso |
|---|---|---|
| `--text-meta` | 11 px | Rótulos: etiquetas de campos, fechas, cargos, «última actualización». Mayúsculas. |
| `--text-caption-sm` | 12 px | Navegación, botones, enlaces de texto, operación y código del inmueble, migas. Mayúsculas. |
| `--text-caption` | 14 px | Textos de ayuda, errores de campo, pie legal. |
| `--text-body-sm` | 16 px | Campos, resúmenes de tarjeta, cuerpo compacto. |
| `--text-body` | 18 px | Cuerpo general, subtítulos de página, título de la tarjeta de inmueble. |
| `--text-body-lg` | 23 px | Títulos de bloque (h3), precio de tarjeta, entradillas. |
| `--text-subheading` | 30 px | Títulos de sección (h2) en celular. |
| `--text-titulo` | 32 px | Títulos de página (h1) en celular. |
| `--text-heading-sm` | 36 px | Títulos de sección (h2) desde 768 px. |
| `--text-heading` | 48 px | Títulos de página (h1) desde 768 px. |
| `--text-hero` | 56 px | Título del hero de la portada desde 641 px. |
| `--text-display` | 96 px | Número del 404. |

✔ `font-size` solo admite `var(--text-*)`, `em` o `inherit`; los tamaños en px solo se permiten para íconos (selector con `icon`/`icono`).

Espaciado de letra (✔ solo tokens): `--tracking-editorial` (0,02 em) en Cinzel; `--tracking-meta` (0,15 em) en mayúsculas; `--tracking-meta-compacto` (0,08 em) en mayúsculas donde el espacio es corto (menú de escritorio, botones del navbar, accesos del hero en celular, insignias del panel). Los `--tracking-*` de la escala (`body-lg`, `body-sm`…) solo acompañan textos en Plus Jakarta de ese tamaño.

Pesos: 400 (`--font-weight-regular`) y 500 (`--font-weight-medium`). Cinzel siempre 400. Números con `font-variant-numeric: lining-nums tabular-nums` (definido en `body`).

### 4.3 Espaciado y medidas

- Escala `--spacing-2` … `--spacing-72`; usar solo esos valores.
- `--page-max-width` 1280 px: ancho máximo de contenido. Textos legales en columna de 760 px; detalle de servicio, 820 px; Nosotros, 900 px.
- Relleno de página interna: `--spacing-24 --spacing-16` en celular; `--spacing-48 --spacing-24 --spacing-32` desde 768 px.
- Separación entre secciones: `--section-gap-mobile` (64 px) y `--section-gap` (120 px).
- `--alto-control` (44 px): alto mínimo de todo botón, enlace con forma de botón y campo. Excepción: botones del navbar de escritorio (40 px, para que el menú quepa en 1280 px).

### 4.4 Forma, líneas y sombras

- ✔ Radios: `0`, `50%` o tokens `--radius-*`. Todos los `--radius-*` valen 0 salvo `--radius-sm` (2 px). El círculo (`50%`) solo en: botón fijo de WhatsApp, reproducir video, avatar y foto del equipo, puntos de los deslizadores.
- Líneas: `1px solid var(--color-linea)`. La línea dorada es `1px` de `--color-oro-profundo`, de 48 px bajo los títulos de página y de 24 px bajo el enlace activo del menú móvil. Las entradillas llevan una línea dorada de 2 px a la izquierda; los mensajes de éxito, una verde.
- Sombras: ninguna en tarjetas, botones ni secciones. Solo se permiten donde algo flota sobre el contenido: el buscador del hero, la barra fija inferior de la ficha en móvil, el panel del menú móvil, el botón fijo de WhatsApp, los botones sobre fotos o video y el CTA del pie. ✔ El valor sale de un token `--shadow-*`; solo el brillo interior (`inset`) de los botones metálicos se escribe en su regla.
- ✔ Nada de `transition: all`: se listan las propiedades que cambian.

## 5. Componentes

Los títulos viven en `components/ui/Editorial.module.css` y se usan con `composes` (primera línea de la regla). Una página nueva **no** copia estas reglas: compone la clase. Las clases compuestas solo fijan tipografía; márgenes y alineación los pone cada módulo, sin repetir propiedades de la clase compuesta (con `composes` el orden entre archivos no está garantizado).

| Clase | Qué es |
|---|---|
| `tituloPagina` | `h1` de toda página interna: Cinzel `--text-titulo` → `--text-heading` (768 px), línea dorada de 48 px debajo, alineado a la izquierda. |
| `tituloPaginaCentrado` | El mismo `h1` centrado, con la línea al centro. Solo pantallas sueltas: error y 404. |
| `tituloSeccion` | `h2`: Cinzel `--text-subheading` → `--text-heading-sm`. Centrado en la portada y en «Nuestro equipo»; a la izquierda en la ficha. |
| `tituloBloque` | `h3`: Cinzel `--text-body-lg`. Secciones de Nosotros, legales, consignación, tarjetas de servicios, nombres del equipo. |

**Rótulo** (etiquetas de campos, fechas, cargos, conteos): `--text-meta`, peso 500, mayúsculas, `--tracking-meta`, `--color-grafito`. Se escribe en cada módulo porque suele ir en selectores compuestos (`.form .label`).

### 5.1 Botones y enlaces

Todos rectangulares, `min-height: var(--alto-control)`, texto `--text-caption-sm` en mayúsculas con `--tracking-meta` y peso 500.

- **Primario:** fondo `--color-verde-bosque`, texto blanco; hover `--color-verde-profundo`. «Buscar», «Detalles de la propiedad», «Contactar agente» en la ficha, «Enviar», WhatsApp de contacto, servicios y vacíos.
- **Contorno:** borde 1 px verde (o tinta en «Cargar más» y «Cerrar sesión»), fondo transparente; hover relleno. Botón secundario junto a un primario (404, error, «Ver en English»).
- **Dorado:** `--gradiente-oro`, texto tinta. Solo el CTA de WhatsApp del pie.
- **Enlace de texto:** verde, mayúsculas, subrayado de 1 px separado 6 px («Contactar agente» en la tarjeta, «Ir al formulario», «Ver todas…», «Volver»).
- Deshabilitado: fondo `--color-ceniza`, texto grafito.
- Foco: anillo de 2 px verde (`outline` o `box-shadow 0 0 0 2px`), separado del borde; sobre fondos oscuros, oro.

### 5.2 Campos

Fondo blanco, borde `1px var(--color-linea)`, ángulos rectos, `min-height: var(--alto-control)`, texto `--text-body-sm`. Foco: borde verde. Error: borde `--color-error` y mensaje `--text-caption` debajo. Etiqueta siempre visible encima, como rótulo. Los filtros del catálogo usan Mantine con el tema público y las mismas etiquetas.

### 5.3 Navbar y menú móvil

- Navbar fijo arriba, fondo crema, línea inferior. Logo + «JF Propiedad Raíz» en Cinzel. Enlaces en mayúsculas `--text-caption-sm` con `--tracking-meta-compacto` desde 1200 px; el activo en verde con una línea dorada fina debajo (sin caja). A la derecha: «Ver en English» (contorno) y WhatsApp (primario), 40 px de alto.
- Debajo de 1200 px: botón de menú que abre un panel crema de 320 px con enlaces centrados en mayúsculas separados por líneas finas; el activo en verde con línea dorada corta; idioma y WhatsApp abajo.
- Debajo de 768 px: chevron «Volver» (`VolverMovil`) verde de 20 px en un área de 44 px, alineado con el logo, bajo el navbar; en la ficha va a la izquierda de las migas. No aparece en la portada.

### 5.4 Hero de la portada

Foto (o video, `VIDEO_HERO` en `src/lib/hero.ts`) a sangre completa con `--velo-hero`. Título Cinzel blanco (`--text-titulo` → `--text-hero`), subtítulo, accesos rectangulares a Venta y Alquiler con vidrio sutil y borde blanco de 1 px. Buscador: barra recta con divisiones verticales finas y «Buscar» pegado a la derecha; es la única sombra marcada del sitio. El video se carga después de `load` y aparece con fundido. Desde 641 px va el video completo; en el celular, la versión vertical ligera (`VIDEO_HERO_MOVIL`, ~760 KB) y solo si el navegador confirma Wi-Fi o cable. Con datos móviles, sin poder confirmar la conexión (Safari, Firefox), con «reducir movimiento» o con ahorro de datos queda la imagen, que es su primer fotograma (el video no cabe en el presupuesto de 1 MiB de la portada).

### 5.5 Tarjeta de inmueble

Sin borde ni sombra, fondo crema y una línea inferior. Foto 4:3 con leve acercamiento al pasar. Insignias rectangulares en mayúsculas: «Nuevo» (esmeralda metálico, arriba a la izquierda) y «Destacada» (oro metálico, arriba a la derecha). Debajo: operación y código en `--text-caption-sm`, título Cinzel `--text-body`, ubicación en mayúsculas, características en una fila separadas por líneas verticales finas, precio Cinzel `--text-body-lg`, «Detalles de la propiedad» (primario) y «Contactar agente» (enlace de texto). En la portada, las destacadas entran con fundido y 24 px de subida al hacer scroll (solo CSS, `animation-timeline: view()`).

### 5.6 Listados, filtros y estados

Encabezado con `tituloPagina`. Filtros sin caja: líneas arriba y abajo, etiquetas como rótulo, botones en mayúsculas. Fila básica: tipo, condición (venta y alquiler), ubicación y precio. La condición se muestra en la tarjeta y la ficha tras la operación, con el mismo estilo: «Venta · Obra gris». Grilla 1 → 2 (768) → 3 (1024) → 4 (1280) columnas con 32 px vertical y 24 px horizontal. Conteo y «Fin de la lista» en mayúsculas grafito. Esqueletos en `--color-arena-suave` con pulso suave. Vacío y error con ícono dorado, título Cinzel y botón.

### 5.7 Ficha

Migas en mayúsculas con «/». Operación en mayúsculas verdes con línea dorada debajo; título `tituloPagina`; ubicación en mayúsculas con un pin gris decorativo. Galería con controles cuadrados (solo «reproducir» es circular). Desde 1025 px, un solo recuadro lateral con precio Cinzel, WhatsApp y características; más angosto, precio y WhatsApp en barra fija inferior y características sueltas. Características como ficha técnica (nombre a la izquierda, valor a la derecha, línea por fila); con enlace de Google Maps, la primera fila es «Ver en el mapa», con un pin blanco en un círculo de 32 px en esmeralda metálico (`--gradiente-esmeralda-brillo`, como el botón flotante de WhatsApp); puntos de interés en lista a dos columnas con líneas; video y tour 360° separados por aire y una línea; títulos de sección con `tituloSeccion`.

### 5.8 Páginas internas

Servicios, Nosotros, Contacto, Consignación y legales: `tituloPagina`, sin cajas blancas ni sombras. Secciones separadas por una línea superior y aire; entradillas con línea dorada a la izquierda; tarjetas de servicio como bloques con línea superior que se vuelve dorada al pasar y la foto principal en un círculo de 72 px a la izquierda. Equipo: tarjeta sin caja con línea inferior, foto o avatar circular con iniciales en Cinzel y borde dorado. Contacto: WhatsApp, correo y redes apilados en móvil y tableta; desde 1024 px, una columna por medio con línea fina entre ellas.

### 5.9 Error y 404

Centrados. El 404 muestra «404» en Cinzel `--text-display` con oro metálico recortado; ambos usan `tituloPaginaCentrado`, texto grafito y dos botones (primario y contorno).

### 5.10 Pie

Fondo `--gradiente-esmeralda`, texto blanco. Nombre y títulos de columna en Cinzel (`--color-oro-claro`). CTA de WhatsApp dorado y rectangular. Redes en cuadros de borde fino blanco. Línea blanca sutil antes de la barra legal, con espaciado amplio. «Acceso administrador» es el último enlace de esa barra, con el mismo estilo que los legales.

### 5.11 Panel `/admin` y login

Mantine con `admin/admin-editorial.css` (se importa después de los estilos de Mantine): radios en 0, títulos y títulos de modal en Cinzel, encabezados de tabla y pestañas en mayúsculas, insignias rectangulares, pestaña activa con línea dorada. Cabecera crema con línea inferior. Login: tarjeta sin sombra con línea fina, título con línea dorada y botón de Google en mayúsculas. Estado de inmuebles y servicios («Activo»/«Oculto», `EstadoPublicacion`): texto en mayúsculas `--text-caption-sm` con `--tracking-meta-compacto`, verde bosque si está activo y grafito si está oculto, sin caja ni fondo, para que no parezca un botón. Acciones de cada fila, de más a menos visible: «Activar» primario (relleno verde, es la acción que publica), «Editar» contorno verde y «Ocultar» discreto (borde gris). Un componente nuevo del panel no necesita CSS propio para verse bien; si lo necesita, sigue estas mismas reglas.

## 6. Imágenes e íconos

- Fotografía con luz natural diurna, verticales corregidas, tratamiento cálido y sin filtros. Galería mínima: fachada, sala, cocina, habitación principal, baños, zonas comunes y vista.
- Contenedores rectos (sin radio); sin gráficos abstractos ni decorativos.
- Íconos de Phosphor, trazo fino, en verde, tinta, grafito u oro profundo; tamaño en px o `em`.
- WebP con `srcset` responsivo y `loading="lazy"`; la imagen del hero con prioridad (es el LCP de la portada).
- Archivos de `public/videos` y `public/images`: caché de un año e `immutable` (`src/lib/cache-estaticos.ts`). Nunca se reemplaza uno con el mismo nombre: si cambia, se sube con otro (`hero-2.mp4`) y se actualiza la referencia.

## 7. Estructura

### 7.1 Portada (orden cerrado por AC2.6)

1. Navbar.
2. Hero con titular, accesos a Venta y Alquiler (AC2.6.1) y buscador.
3. «Destacadas» (`destacada = true`, `status = ACTIVE`; AC2.6.2, AC2.6.3).
4. Vista previa de servicios con CTA hacia `/contacto` (AC2.6.2).
5. Bloque «Nosotros» con el extracto y «Conocer más» (AC2.6.4).
6. Logos de empresas aliadas, última sección; solo si hay al menos una (AC2.6.6).
7. Pie.

Si no hay destacados, servicios o extracto, el bloque no se renderiza (AC2.6.5). Sin testimonios, cifras, asesores, zonas ni formulario (AC2.6.7).

### 7.2 Navegación y páginas

Inicio, Venta, Alquiler, Proyectos, Servicios, Nosotros, Contacto y Consignar inmueble en el navbar; idioma en navbar y pie. Máximo tres clics hasta cualquier inmueble. Páginas: portada, listados (pestañas independientes), ficha `/propiedad/[slug]` (sin mapa), servicios y su detalle, Nosotros, Consigne su propiedad (único formulario), Contacto (sin formulario), legales, 404 y error.

## 8. Cómo construir algo nuevo (obligatorio)

1. **Busque la pieza en §5.** Si existe, úsela: `composes` de `Editorial.module.css` o la clase del componente.
2. **Solo tokens** (§4). Si falta un valor, agréguelo a `globals.css` con un comentario de uso y documéntelo aquí en la misma PR.
3. **Cinzel para titulares y cifras, Plus Jakarta para el resto; mayúsculas espaciadas para metadatos, botones y navegación.**
4. **Sin cajas ni sombras:** separe con aire y líneas finas.
5. **Móvil primero**, con controles de al menos `--alto-control`, foco visible y `prefers-reduced-motion` respetado.
6. **Corra `npm test -w @jf/client`**: `estilos-estandar.test.ts` falla ante cualquier valor suelto y `css-variables.test.ts` ante variables sin definir.
7. **Si el cambio contradice este documento**, actualice primero el documento con la decisión (quién la pidió y por qué) y luego el código.

## 9. Referencias

- **docs/TASKS.md:** fuente de verdad del alcance y de los AC vinculantes.
- **docs/PERFORMANCE.md:** presupuestos y umbrales; §10.5 explica el costo de Cinzel en el LCP.
- **Samara** (sistema base original) y **Nakada Design** (conversión inmobiliaria): referencias históricas; prevalece lo escrito aquí.
