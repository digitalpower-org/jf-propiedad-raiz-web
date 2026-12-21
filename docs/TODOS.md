# TODOS — Seguimiento de progreso (split por desarrollador)

> **Proyecto:** jfpropiedadraiz.com · **Fuente de alcance:** `docs/DEVELOPMENT-PLAN.md` y `TASKS.md` (decisiones D1–D36).
> Este archivo solo registra **estado**. Para detalle, criterios de aceptación y justificaciones, consultar el plan y `TASKS.md`.

## Reglas para agentes

1. Marcar `[x]` solo cuando se cumpla el DoD de ese nivel (`docs/DEFINITION-OF-DONE.md`): historia (US) o macro tarea (MT).
2. Una MT se marca completa solo cuando **todas** sus historias (US) están marcadas y sus dependencias (`←`) están cerradas.
3. No iniciar una MT con dependencias abiertas. No editar el plan ni `TASKS.md` desde aquí; cualquier cambio de alcance se hace primero en esos documentos.
4. `COULD` = diferible: no bloquea el release ni a MT6.2.
5. Las prioridades `MUST`/`SHOULD` de cada historia están en `TASKS.md`.
6. **Responsables:** `[D1]` = Dev 1 (backend/BFF/Functions + route handlers `packages/client/src/app/api/**`, `packages/client/src/server/**`, `packages/client/src/proxy.ts`), `[D2]` = Dev 2 (frontend/Next.js UI: páginas `app/[locale]/**`, componentes cliente, formularios UI), `[D1+D2]` = mixto (coordinar).

**Asignación base (según `docs/DEVELOPMENT-PLAN.md`):** Dev 1 → MT1.1, MT1.2, MT1.4, MT2.1, MT2.2, MT3.1 (incluye todo el BFF en `packages/client`). Dev 2 → MT0.4 (UI/i18n routing), MT1.3, MT2.3, MT3.2, MT4.1 (UI), MT4.2 (UI), MT5.1, MT5.2. Otras MTs se asignan por componentes (BFF/server → D1, UI → D2).

**Cadena crítica:** MT0.1 → MT0.2 → MT0.4 → MT0.5 → MT1.1 → MT1.2 → MT2.1 → MT2.2 → MT2.3 → MT4.1 → MT4.2 → MT5.1 → MT6.1 → MT6.2

---

## FASE 0 — Habilitadores

- [x] **MT0.1** `[D1+D2]` Planificación, proceso y decisiones (DoD, ramas, commits, QA, flujos de auth) ← —
- [x] **MT0.2** `[D1+D2]` Repositorio y tooling (monorepo, lint/format, CI con 7 gates; el 8.º llegó en MT6.2) ← MT0.1
- [ ] **MT0.3** `[D1]` Infraestructura, cuentas y entornos (Firebase Blaze, R2, Resend, Translation, Secret Manager → .env, Scheduler eliminado, alerta presupuesto pendiente) ← MT0.1
  **Estado 2026-12-09:** proyecto `jf-propiedad-raiz` en la cuenta de Google de la empresa, plan **Blaze** activo con alerta de presupuesto (COP 40.000/mes, sin límite que pause servicios) y región **us-east4** (Firestore ya creado ahí; Functions ya en us-east4). APIs activas: Translation, Secret Manager, Cloud Build, Cloud Run, Artifact Registry, App Hosting y Eventarc. Secretos creados: `BFF_INTERNAL_KEY` y `SESSION_JWT_SECRET`; rol `roles/cloudtranslate.user` a la cuenta de servicio de cómputo (Translate v2 probado). Configuración versionada en `packages/client/apphosting.yaml` y alias `prod` (#173); pasos en `docs/DEPLOY.md`.
  **Estado 2026-12-14:** R2 listo: bucket `jf-media`, token, regla de ciclo de vida de `pending/` (1 día), URL pública r2.dev y CORS con `hosted.app`, `jfpropiedadraiz.com` y `www` (preflight PUT verificado: 204 desde `hosted.app`, 403 desde otro origen). Secretos de R2 y Resend en Secret Manager. Functions desplegadas en us-east4 (2026-12-10) y backend de App Hosting `jf-web` en línea en `https://jf-web--jf-propiedad-raiz.us-east4.hosted.app` (rama `main`, `NEXT_PUBLIC_NOINDEX=1`).
  **GAP:** dominio `media.jfpropiedadraiz.com` para R2: espera el paso del DNS a Cloudflare (nameservers en Hostinger). CI usa clave falsa de Resend por diseño.
- [x] **MT0.4** `[D1+D2]` Andamiaje técnico: contratos y base i18n ← MT0.2
  - [x] US0.1 `[D1]` Contrato API (2 OpenAPI), `shared-types`, catálogo de errores y helper `buildWhatsAppUrl` (D35)
  - [x] US0.4 `[D2]` Internacionalización por rutas `/es` y `/en`
  - [x] US7.6 `[D1+D2]` (arranque) Playwright móvil/escritorio, `lighthouserc.json`, análisis de bundles (gates informativos)
- [x] **MT0.5** `[D1]` Esqueleto desplegable (App Hosting + Functions + Firestore, health + función trivial) ← MT0.3, MT0.4
  - Emulators: `firebase emulators:start --only apphosting,firestore,functions,auth` levanta exitosamente
  - Health: Endpoints `/health` (Functions) y health check BFF probados con éxito
  - `apphosting.yaml`: hoy vive en `packages/client/apphosting.yaml` (directorio raíz del backend de App Hosting); en la raíz queda solo `apphosting.emulator.yaml`
  - Datos seed: `npm run emulators` los persiste en `~/.firebase/emulators/firestore-data` (`--import/--export-on-exit`); `emulators:be` y `emulators:clean` arrancan sin datos

> **Hito 0:** repo, CI, Firebase/emuladores, cuentas, secretos, alerta de presupuesto, contratos, i18n base y esqueleto desplegado.

---

## OLA 1 — Núcleo: autenticación, BFF y operación base

- [x] **MT1.1** `[D1]` BFF y seguridad interna ← MT0.3, MT0.4, MT0.5
  - [x] US0.2 `[D1]` BFF de Next.js, `routes.ts` generado, `proxy.ts` (404/405), `X-Internal-Key`
    - 2026-12-05: `gen:routes:check` vuelve a pasar. Las operaciones internas sin origen en el BFF se declaran con `x-bff-exempt: '<motivo>'` en `openapi.backend.yaml` (`GET /health` y el webhook de Resend; `GET /api/v1/consignments/email-notifications` dejó de estar exenta el 2026-12-06 al crear su ruta BFF). La lógica está en `packages/client/scripts/gen-routes-lib.mjs` y `src/server/gen-routes-lib.test.ts` la prueba y verifica las specs reales, así que el check corre con los tests de CI.
- [x] **MT1.2** `[D1+D2]` Autenticación end-to-end (incluye seed de `authorized_users`) ← MT1.1, MT0.3
  - Evidencia: `POST /api/auth/logout` → 204 + cookie `__session` borrada; `admin/(protected)/` creado con guard servidor (`force-dynamic` + cookie); `e2e/auth-session.spec.ts` creado; seed verificado (63 tests functions). E2E verificado: `POST /api/auth/session` → 200 + `Set-Cookie __session` para `admin@test.local`; guard de `/es/admin` sin cookie redirige a `/es/admin/login`; guard de `/es/admin` con cookie válida → 200 admin HTML.
  - [x] US1.1 `[D1]` Lista blanca verificada por el backend
  - [x] US1.2 `[D1]` `POST /api/auth/session` (BFF route handler)
  - [x] US1.3 `[D1]` Guard y propagación de identidad (`X-User-*`) (BFF)
  - [x] US1.4 `[D1]` `POST /api/auth/logout` (BFF route handler)
  - [x] US1.5 `[D1+D2]` Front: ciclo de sesión, renovación, protección de `/admin`
    - Evidencia: `lib/firebase-client.ts`; `lib/auth-session.ts` (single-flight `renewSession`); `admin/login/page.tsx` (Google sign-in); `admin/(protected)/layout.tsx` (guard servidor); `auth-renew.ts` borrado; `package.json` +firebase; tipo esperado (tsc) por falta de install.
    - [x] `[D2]` UI/guard cliente: rutas `/admin/**`, layout/guard, Firebase Auth (`signInWithPopup`/`getIdToken`), renovación single-flight ante 401 y redirección al login (AC5.4.7) — AC1.5.7 resuelto en #103: `cerrarSesion` (`lib/logout.ts`) hace `signOut`, borra la cookie y va a `/`
    - [x] `[D1]` Endpoints BFF: `/api/auth/session`, `/api/auth/me`, `/api/auth/logout` + JWT `__session` + propagación `X-User-*`
    - [x] `[D2]` UI/guard cliente: rutas `/admin/**`, layout/guard, Firebase Auth (`onAuthStateChanged`/`onIdTokenChanged`), renovación single-flight ante 401 y redirección al login (AC5.4.7) — completado; revertido `00ffbef` (redirect temporal a `/es/`) y verificado E2E `admin-guard` + `auth-session` — AC1.5.7 resuelto en #103: `cerrarSesion` (`lib/logout.ts`) hace `signOut`, borra la cookie y va a `/`
  - [x] US1.6 `[D1]` `GET /api/auth/me` (BFF route handler)
- [x] **MT1.3** `[D2]` Fundamentos de front compartidos ← MT0.4 — cerrado 2026-12-07: US5.4 cerrada
  - [x] US5.4 `[D2]` Cliente HTTP centralizado y `ApiError` (evidencia: `lib/api-error.ts` + `lib/http-client.ts`; duplicado corregido; `ErrorBoundary` stub creado) — cerrado 2026-12-07: AC5.4.8 con `app/[locale]/error.tsx` y `app/global-error.tsx` (pantalla en español/inglés, «Reintentar» con `retry()` de Next 16, enlace al inicio y el digest como código de referencia, sin mensaje técnico). Se borró el `ErrorBoundary` de prueba. AC5.4.6 (bloque con «Reintentar» al fallar la carga) ya estaba en el catálogo y en el panel
- [x] **MT1.4** `[D1]` Revalidación y traducción ← MT1.1, MT0.3
  **GAP:** Revalidación cableada y probada en integración para las 5 escrituras de inmueble (crear, actualizar, activar, ocultar, borrado lógico). Traducción create/update de inmuebles, servicios y Nosotros cableada y probada con tests unitarios de handler y de integración HTTP (`translateContentFields` + revalidación). UI del editor de inmuebles hecha (2026-12-06): indicador «Actualizada/Pendiente» e interruptor de traducción automática por campo, interruptor global y «Reintentar traducción» (AC4.1.4, AC0.5.6); el backend ahora reintenta un campo «Pendiente» aunque su español no cambie. La MT sigue abierta hasta su E2E.
  - [x] US0.3 `[D1]` Revalidación bajo demanda
  - [x] US0.5 `[D1]` Traducción ES→EN selectiva por campo + edición manual — cerrado 2026-12-07 con el E2E `e2e/admin-traduccion.spec.ts` (@backend). El E2E encontró dos fallas, corregidas: los repositorios de inmuebles, servicios y Nosotros no guardaban `enPendiente` (AC0.5.11: con la traducción automática apagada el campo quedaba «Actualizada»), y el editor reenviaba el inglés viejo al reintentar, que el backend tomaba como manual (AC0.5.6)
  **Nota:** AC0.5.5 quedó formalizado con D38 (`docs/TASKS.md`): `enPendiente: true` por campo en `Translatable` es la forma oficial de indicar traducción pendiente, equivalente a la bandera global `traduccionPendiente: true` del texto original. No se añade el campo global a `docs/openapi.backend.yaml` ni a `shared-types`.
- [x] **MT1.5** `[D1]` Operación base y despliegue temprano ← MT0.5, MT1.1, MT1.4
  - [x] US6.1 `[D1]` (andamiaje) Datos de ejemplo reproducibles ← Paquete: `packages/functions/src/seed/sample-data.ts`
  - [x] US6.2 `[D1]` Costos y presupuesto bajo control ← Paquete: `packages/functions/src/budget-config.ts`
  - [x] US6.3 `[D1]` (despliegue temprano) ← Paquete: `packages/functions/src/seed/early-deployment.ts`

---

## OLA 2 — Dominio backend y catálogo público

- [x] **MT2.1** `[D1]` Dominio de inmuebles y media ← MT1.1, MT1.2, MT1.4, MT0.3
  - [x] US1.7 `[D1]` Ciclo de vida del inmueble y código secuencial
  - [x] US1.8 `[D1]` URLs presignadas de R2
  - [x] US1.9 `[D1]` Confirmación de subida y derivados
- [x] **MT2.2** `[D1]` Consulta pública y vigencia ← MT2.1, MT1.2, MT1.4, MT0.3
  - [x] US1.10 `[D1]` Consulta pública (filtros, orden, cursor, índices)
  - [x] US1.11 `[D1]` Bandera «Nuevo» (sin tarea programada: se calcula al pintar) — ACs son de frontend (`isNewProperty(createdAt)` en UI); backend ya expone `createdAt` en la respuesta
  - [x] US7.4 `[D1]` (backend) `PropertyCard` tipos en `shared-types` ya existen (AC7.4.1); compresión/caché son de infraestructura
- [x] **MT2.4** `[D1]` Seed de catálogo ← MT2.1, MT2.2
  - [x] US6.1 `[D1]` (catálogo) Inmuebles, servicios y Nosotros; idempotente, traductor falso
- [x] **MT2.3** `[D2]` Catálogo público (UI) ← MT2.2, MT2.4, MT1.3, MT0.4  ← MT2.2 bloquea MT2.3 — sin backend de consulta pública, el catálogo usa mocks  ← MT2.4 (seed de catálogo) es prerequisito para datos reales — cerrado 2026-12-06: US2.2 y US7.1 cerradas
  - [x] **US2.1** `[D2]` Pestañas independientes
  - [x] **US2.2** `[D2]` Buscador, skeletons y estados de carga — cerrado 2026-12-06: filtros de frontend de área de lote, parqueaderos y amenidades (AC2.2.1; `PropertyCard` ahora trae `areaLote`, `parqueaderos` y `amenidades`, cambio aditivo del contrato pendiente de aprobación de backend) y tarjeta de carga con `Skeleton` de Mantine sobre las clases de la tarjeta real, imagen 4:3 y mismo alto (AC2.2.8). 2026-12-09 (#174): filtros compactos con Mantine —tipo, ubicación en cascada y precio con dos extremos a la vista; el resto en «Más filtros»—, barra sobre la grilla y sin selector de operación (PERFORMANCE.md §10.4)
  - [x] **US2.3** `[D2]` Scroll infinito
  - [x] **US2.4** `[D2]` Ficha técnica con SEO y puntos de interés — 2026-12-09 (#176): el visor 360° (AC2.4.7) no llegaba a crear Pannellum y el modal quedaba negro; corregido y probado con panorámica real en Chromium con WebGL. Videos: Shorts admitidos y miniatura `hqdefault`
  - [x] **US2.5** `[D2]` Botón de WhatsApp (usa `buildWhatsAppUrl`)
  - [x] **US2.6** `[D2]` Portada (Home)
  - [x] **US2.7** `[D2]` SEO técnico (parte inmuebles del sitemap) — 2026-12-09: favicon vectorial, manifiesto, imagen al compartir 1200×630 (Open Graph y X) en todas las páginas e inicio con la marca primero en el título
  - [x] **US7.1** `[D2]` Interfaz Mobile First — cerrado 2026-12-06: AC7.1.1: los 14 `@media (max-width)` que quedaban en 10 hojas pasaron a `min-width` (base = celular). Verificado con capturas de estilos calculados en 13 anchos (320 a 1280 px, bordes de cada breakpoint) antes y después: sin diferencias
  - [x] **US7.3** `[D2]` Imágenes y multimedia bajo demanda
  - [x] **US7.4** `[D2]` (cliente) API y caché eficientes
- [x] **MT3.2** `[D2]` Páginas legales (adelantadas a Ola 2) ← MT0.4, MT1.4
  - [x] US5.3 `[D2]` Aviso de privacidad, tratamiento de datos y términos

---

## OLA 3 — Consignación y correo

- [x] **MT3.1** `[D1+D2]` Consignación end-to-end ← MT1.1, MT1.3, MT3.2, MT0.4, MT0.3
  - [x] US3.1 `[D1+D2]` Formulario «Consigne su Propiedad» — cerrado 2026-12-07: AC3.1.1–AC3.1.7 con pruebas unitarias y E2E
    - [x] `[D1]` Endpoint BFF/Functions `POST /api/consignments` (integración Resend, validación, límite de envíos)
    - [x] `[D2]` UI formulario `app/[locale]/consigne-su-propiedad` (campos, consentimiento, manejo 429/422/500)
  - [x] US3.2 `[D1]` Notificación por correo con Resend (BFF/Functions)
    - **Nota:** Evidencia local 23 nov 2026: `POST /api/consignments` vía BFF en `:5002` y `POST /api/v1/consignments` directo en `:5001` → `200` con correos recibidos por admin y solicitante; honeypot → `200`/`enviado:false`; 6.º envío → `429`; `CONSENT_REQUIRED`, `VALIDATION_ERROR`, `VALIDATION_ERROR` por falta de `X-Client-IP`, `401` por clave inválida y `405` por GET verificados.
    - **Evidencia AC3.2.6:** Daniel Pacheco, 2026-11-23T18:44:10Z; Resend muestra DNS y dominio verificados el 12 nov 2026 (`docs/reports/resend-evidencia.png`). `GET /domains/{domain_id}` devuelve `jfpropiedadraiz.com` con `status=verified`, DKIM `resend._domainkey` TXT `verified`, SPF `rsend` y `send` CNAME `verified`; correo recibido por admin con `SPF_PASS`, `DKIM_VALID_AU`, `DKIM_VALID` y `d=jfpropiedadraiz.com`. US3.2 cerrada.
  - [x] US3.3 `[D2]` Consentimiento de tratamiento de datos (UI)
  - [x] US3.4 `[D1]` Protección contra bots y límite de envíos (BFF/Functions)
- [ ] **Monitoreo de entrega de correo** `[D1]` (webhook Resend; US3.2, AC3.2.8–AC3.2.12) ← MT3.1, MT1.1, MT0.3
  **Nota:** no lleva código MT propio; `MT3.2` son las páginas legales (`docs/DEVELOPMENT-PLAN.md`). Backend completo en #100; queda abierto solo por la verificación manual en Resend.
  - [x] T1 Contrato y documentación (openapi.backend.yaml, TASKS, DATABASE, BACKEND-ARCHITECTURE, QA, TODOS)
  - [x] T2 Configuración y env (RESEND_WEBHOOK_SECRET, CONSIGNMENT_NOTIFICATION_TTL_SECONDS)
  - [x] T3 Dominio y puerto de notificación (tipos, puerto repositorio)
  - [x] T4 Correlación en el envío (tags admin/client en EmailSender.send, requestId en response)
  - [x] T5 Verificación de firma y webhook (puerto DeliveryWebhookVerifier, adaptador Resend, caso de uso registrar, handler, raw body en appBuilder)
  - [x] T6 Consulta de notificaciones (caso de uso obtener, handler, X-Internal-Key)
  - [x] T7 Wiring y rutas (API_PATHS, routes.ts con guards, handlers, buildUseCases, composition, appBuilder)
  - [x] T8 Persistencia Firestore (repositorio, colección consignment_email_notifications, TTL, idempotencia)
  - **Tests:** unitarios (filtro tag, casos de uso, verificador), integración supertest (webhook firmado admin/client/sin tag, replay, firma inválida, consulta autorizada/sin clave, expiradas, tags en envío), mutación requerida (romper filtro tag o verificación firma → test falla)
  - **Verificación manual:** configuración webhook en dashboard Resend (eventos, secreto, prueba de envío). 2026-12-10: webhook creado en Resend apuntando a Functions de producción y `RESEND_WEBHOOK_SECRET` en Secret Manager; falta una consignación real en producción que confirme la recepción de eventos
  - [x] Consumo en BFF/cliente (2026-12-06): ruta pública `GET /api/consignments/email-notifications` (se quitó `x-bff-exempt`) y aviso en el formulario. Regla en `lib/consignment/email-monitor.ts`: `email.delivered` = éxito; `email.bounced`, `email.complained`, `email.failed`, `email.suppressed` = fallo; consulta cada 5 s y, ante fallo o 60 s sin entrega, aviso «Estamos experimentando retrasos con el correo» con «Enviar por WhatsApp». Tests unitarios, de componente y E2E con reloj simulado. Falta la verificación con un webhook real de Resend.

---

## OLA 4 — CMS y gestión

- [x] **MT4.1** `[D1+D2]` CMS de inmuebles y media ← MT2.1, MT1.4, MT1.3, MT1.2, MT2.3
  - [x] US4.1 `[D1+D2]` CRUD de inmuebles — auditado 2026-12-07: backend (AC1.7.10, AC1.7.11) completo (#195); vista «Papelera» con restaurar (AC4.1.1) y aviso de 30 días al eliminar (AC4.1.7) en #196. Gate D14 (docs/DELETE-PROPERTY-PURGE.md §7) cumplido 2026-12-18: restore completo verificado en staging y UI de Papelera verificada en producción; backfill en producción (`--dry-run`) con `escaneados: 0`, `candidatos: 0`, `idsInvalidos: []` y `errores: 0`, sin necesidad de `--apply`; TTL `ACTIVE` en `properties.expiresAt`, `rate_limits.expiresAt` y `consignment_email_notifications.expiresAt`; lifecycle R2 activo con `pending/` a 1 día y `softdeleted/` a 31 días, sin expiración sobre `derivados/` (evidencia `docs/evidencia-r2-lifecycle.png`; `docs/DEPLOY.md` §4).
    - [x] `[D1]` BFF/Functions CRUD (`/api/properties`, dominio, validación, transiciones) — evidencia `edff459` + tests integración
    - [x] `[D2]` UI panel `/admin/propiedades`: listado (#132), editor (#133), eliminar, validación por campo (AC4.1.12), puntos de interés (#145), vistas previas de tarjeta y ficha (AC4.1.9, #148). Traducción por campo (AC4.1.4): indicador, interruptor por campo y global, y «Reintentar traducción».
  - [x] US4.2 `[D1+D2]` Uploader de fotos con reordenamiento y portada — AC4.2.7 (backend) resuelto 2026-12-17: al guardar la edición se borran de R2 los derivados de fotos y panorámicas quitadas (antes quedaban huérfanos; la papelera solo archiva al eliminar el inmueble completo). La reducción a 2048 px en el navegador (AC4.2.9) ya está
    - [x] `[D1]` Presigned URL + confirmación R2 (`/api/media/presigned-url`, `/api/media/confirm`) — evidencia `edff459` + tests integración
    - [x] `[D2]` Uploader UI: subida, portada y orden (#134)
  - [x] US4.3 `[D1+D2]` Videos y panorámicas 360°
    - [x] `[D1]` Endpoints/media BFF/Functions — evidencia `edff459` + tests integración
    - [x] `[D2]` UI panel: bloque «Videos de YouTube» (hasta 2 enlaces, formato validado en el cliente) y bloque «Panorámicas 360°» (hasta 3 JPG 2:1, subida con `recurso: 'panorama'`, comprobación 2:1 antes de subir), separados de la grilla de fotos. La vista previa los muestra sin guardar. Límites del backend con mensaje en español. Al quitar una foto o una panorámica, al guardar la edición se borran sus derivados de R2 (la papelera solo archiva al eliminar el inmueble completo).
  - [x] US7.4 `[D2]` (panel) TanStack Query, debounce, timeouts — cerrado 2026-12-07: un cliente de consultas compartido por el panel con datos frescos 60 s y sin recargar al volver a la pestaña; las escrituras invalidan las listas y los editores siempre piden la versión actual, para no guardar con un `updatedAt` viejo (AC7.4.6, AC4.1.8). `httpClient` corta a los 15 s las lecturas y a los 30 s las escrituras, que pueden incluir la traducción y el arranque en frío; la confirmación de fotos espera 60 s. El panel avisa en español con «Reintentar» sin bloquear el resto de la página (AC7.4.10). Red y 5xx se reintentan hasta 3 veces; un 4xx o un tiempo agotado, no (AC5.4.9). AC7.4.9 no aplica: el panel no tiene campos con sugerencias del servidor
  - [x] US7.5 `[D2]` Panel y subidas con datos móviles — cerrado 2026-12-07: fotos y panorámicas suben de a 2 en paralelo y se agregan en el orden elegido, con progreso y «Reintentar» por archivo; una fallida no detiene a las demás y una subida colgada termina a los 120 s (AC7.5.3, AC7.5.4). Las panorámicas se reducen a 4096 px y las fotos a 2048 (AC7.5.1, AC7.5.2). Borrador local del editor con «Recuperar cambios»/«Descartar», que se borra al guardar (AC7.5.5). Sin conexión: aviso fijo y guardar, subir, activar, ordenar y eliminar deshabilitados, sin perder lo escrito (AC7.5.6). Las listas ya se piden por páginas de 50 (AC7.5.7). Pendiente para después, idea de Diego: al subir más de 2 fotos con datos móviles, aviso con «Estoy en wifi, subir todas» y «Subir de a 2» Aviso al elegir más de 2 fotos o panorámicas desde el celular con datos móviles (2026-12-07): «Subir solo 2» o «Estoy en wifi: subir las N», que no vuelve a preguntar en ese editor; detecta wifi/celular con la Network Information API y, donde no existe (iPhone), pregunta en pantallas táctiles
- [x] **MT4.2** `[D1+D2]` CMS de contenido ← MT1.4, MT1.3, MT1.2, MT4.1
  - [x] US4.4 `[D1+D2]` Gestión de Servicios
    - [x] `[D1]` CRUD BFF/Functions Servicios
    - [x] `[D2]` UI panel `/admin/servicios`: listado con estado y orden público (subir/bajar se guarda al momento), activar, ocultar con confirmación, crear (queda oculto, al final), editar solo en español con el estado de la traducción por campo (AC0.5.11), galería de obras con el flujo de fotos (AC4.4.6) y eliminar con confirmación. BFF: `GET /api/admin/services` y `/api/admin/services/{idOrSlug}` con sesión; el listado con `includeHidden=true` trae `status` (cambio de contrato aditivo en `ServiceCard`).
  - [x] US4.5 `[D1+D2]` Gestión de la página «Nosotros» — cerrado 2026-12-07: AC4.5.1–AC4.5.7 con pruebas; sin desbordamiento a 360 px
    - [x] `[D1]` CRUD BFF/Functions Nosotros
    - [x] `[D2]` UI panel `/admin/nosotros` (#141) con foto por integrante (AC4.5.2, #146)
  - [x] US7.1 `[D2]` (panel) Mobile First — cerrado 2026-12-07: sin `max-width` en las hojas; listado, editor (y sus vistas previas) de inmuebles, servicios y Nosotros sin desbordamiento horizontal a 360 px
  - [x] US7.5 `[D2]` (listas y borradores) — cerrado 2026-12-07 con US7.5 del panel (aviso sin conexión en servicios y Nosotros)

---

## OLA 5 — Contenido público y contacto

- [x] **MT5.1** `[D1+D2]` Páginas públicas de contenido ← MT2.2, MT2.4, MT2.3, MT0.4
  - [x] **US5.1** `[D2]` Índice y páginas de Servicios (UI) — cerrado por #127 (índice) y #128 (detalle con SEO y cotización por WhatsApp)
  - [x] **US5.2** `[D2]` Pie de página y Contacto (UI) — desvío de AC5.2.1: el correo y la dirección salen de `messages/*.json` (los mismos datos de las páginas legales), no de `NEXT_PUBLIC_CONTACT_*`; el WhatsApp sí sale de `NEXT_PUBLIC_WHATSAPP_NUMBER`
  - [x] **US5.6** `[D2]` Página «Nosotros» (UI) — cerrado por #102 (pinta el documento del backend, sin fecha de «última actualización»), #138 (contenido oficial) y #146 (fotos del equipo)
  - [x] **US7.1** `[D2]` (contacto) Mobile First
  - [x] **US2.7** `[D1]` (cierre) Sitemap completo (Servicios, Nosotros y legales) (BFF/Functions)
- [ ] **MT5.2** `[D1+D2]` Contacto editable `COULD` ← MT4.2
  - [ ] US5.5 `[D1+D2]` Configuración de contacto desde el panel
    - [ ] `[D1]` CRUD BFF/Functions contacto editable
    - [ ] `[D2]` UI panel `/admin/contacto`

---

## OLA 6 — Operación y cierre

- [ ] **MT6.1** `[D1+D2]` Cierre de despliegue y documentación ← MT1.5, MT2.2, MT2.3, MT3.1, MT4.1, MT4.2, MT5.1, MT0.3
  - [ ] US6.3 `[D1+D2]` (resto) README, `ADMIN-GUIDE.md`, `apphosting.yaml`, despliegue final
    - [x] `[D1]` Despliegue App Hosting/Functions, configuración de secretos, verificación BFF — 2026-12-10/12: Functions en us-east4 (`/health` 200), reglas e índices de Firestore desplegados (AC6.3.1), App Hosting `jf-web` desde `main` con `turbo.json` para el monorepo (#182), secretos con `apphosting:secrets:grantaccess`, BFF → Functions con 200 en SSR. Sigue abierto en US6.3: revalidación de Functions a la app en producción (AC6.3.6) y el paso al dominio con visto del cliente (AC6.3.7)
    - [x] `[D2]` Actualización de documentación/UI referencias necesarias — 2026-12-07: `ADMIN-GUIDE.md` en español (AC6.3.4: fotos, portada, inmuebles, servicios, Nosotros, traducción automática y «traducción pendiente»), redactado con los textos reales del panel; README con el camino de clon limpio a sitio con datos (AC6.3.2) y enlaces a la documentación. 2026-12-09: ampliado a manual completo para Juan Fernando (sitio público, campos, videos, 360°, consignación, buenas prácticas, preguntas frecuentes, glosario y uso con NotebookLM o chats de IA)
  - [ ] AC6.2.2 `[D1]` Índices = combinaciones documentadas — evidencia 2026-12-20 para que D1 lo cierre: `firestore.indexes.json` tiene 10 índices compuestos (8 presets, portada y servicios), los 10 en `ARCHITECTURE.md` §5 y `DATABASE.md` §8; sin `AggregationQuery` en `packages/functions/src`. El orden por `precio` con rango quedó decidido el 2026-12-20: se ajustó AC1.10.7 (ver `ARCHITECTURE.md` §5)
- [ ] **MT6.2** `[D1+D2]` Hardening y QA final ← MT6.1 + todas las MUST/SHOULD (excluye MT5.2 y MT6.3)
  - [ ] Repaso de `[Debe NOT]`
    - [ ] `[D1]` Seguridad/BFF/Functions
      - 2026-12-15: revisión de seguridad hecha (0 altos, 3 medios del backend: validación de tamaño y tipo de subidas en Functions, lectura pública en `firestore.rules`, límite global del login). Endurecido el BFF sin tocar el backend: cabeceras de seguridad (frame-ancestors, nosniff, Referrer-Policy, Permissions-Policy, HSTS; CSP completa en modo reporte), clave interna comparada en tiempo constante, errores estándar con `requestId` si el backend no responde o un handler falla (502/504/500 en lugar del 500 de Next), `/api/health` sin textos internos y fuera `/api/auth/refresh` (no estaba en el catálogo). Rutas sin idioma válido (`/xyz/abc`) usan la 404 propia y no la de Next. 2026-12-18: verificado en App Hosting con un registro temporal (#219, #220) y dos redes distintas: Google agrega la IP del visitante y dos saltos propios (`VISITANTE, 35.219.200.x, 192.178.13.x`). El BFF tomaba el penúltimo (el proxy de Google), así que todos los visitantes compartían un mismo límite de lecturas; corregido en `server/ip-visitante.ts` (tercer valor desde el final), usado por las páginas del servidor y por el BFF, y retirado el registro
    - [x] `[D2]` UI/a11y/frontend — 2026-12-07: repaso de los `[Debe NOT]` de interfaz. Corregido: SDK de Firebase en todas las páginas públicas (AC7.2.6, ahora solo en `/admin`); la tarjeta de panorámica descargaba la imagen 360° antes de pulsar y su botón solo se veía con hover (AC7.3.7, AC7.1.9); contraste del botón de WhatsApp, enlace sin nombre en la tarjeta sin foto, encabezados del pie, `role` inválido en servicios del inicio y meta description por defecto. Lighthouse: accesibilidad y SEO 100 en las 26 rutas
  - [ ] US7.2 `[D1+D2]` Presupuesto de rendimiento y de datos (gates bloqueantes)
    - [ ] `[D1]` Métricas backend/indización
    - [x] `[D2]` Presupuesto de bundles/rutas cliente — 2026-12-07: `analyze-bundle.mjs` mide contra el servidor (las rutas son dinámicas) con presupuesto por ruta y bloquea en el Gate 8. CSS público de 46 a 23 KB. Umbrales calibrados y pendiente para llegar a 200 KB en PERFORMANCE.md §10.1. Sin Mantine en las páginas públicas (controles nativos): listados 303 → 229 KB, inicio 263 → 201 KB, legales 199 KB, CSS 12 KB; presupuestos del gate ajustados (PERFORMANCE.md §10.2). Para bajar de 200 KB en listados falta sacar next-intl del cliente. 2026-12-09: Mantine vuelve solo a los filtros de los listados por decisión de producto, 229 → 313,5 KB, umbral 320 KB (PERFORMANCE.md §10.4)
  - [ ] US7.6 `[D1+D2]` (cierre) Lighthouse móvil y presupuesto de bundles fallan la build
    - [ ] `[D1]` Ajustes backend/cache
    - [x] `[D2]` Ajustes UI/bundles — 2026-12-07: Lighthouse móvil bloqueante en el Gate 8 (`npm run perf:ci`, 26 rutas). Rendimiento 89–98, TBT ≤ 274 ms, CLS 0. LCP del inicio y de los listados con umbral temporal (PERFORMANCE.md §10.1)
- [ ] **MT6.3** `[D1]` Autorización por roles múltiples `COULD` ← MT1.2
  - [ ] US1.12 `[D1]` Roles/permisos múltiples (extensión de MT1.2)