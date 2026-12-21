# jf-propiedad-raiz-web

Plataforma web inmobiliaria para JF Propiedad Raíz (Valle de Aburrá). Next.js + Firebase + Cloudflare R2.

- **Para administrar el contenido** (manual de Juan Fernando: sitio, inmuebles, fotos, videos, 360°, servicios, Nosotros, consignación y preguntas frecuentes; también sirve para cargarlo en NotebookLM o en un chat de IA): [`ADMIN-GUIDE.md`](ADMIN-GUIDE.md).
- **Para desarrollar:** sigue esta página.

## Estructura

| Paquete                  | Qué es                                                                 |
| ------------------------ | ---------------------------------------------------------------------- |
| `packages/client`        | Sitio público, panel `/admin` y BFF (Next.js, App Router, Mantine).     |
| `packages/functions`     | Backend en Firebase Functions (Express, arquitectura limpia, Firestore). |
| `packages/shared-types`  | Tipos y catálogo de errores compartidos.                               |

## Requisitos

- Node `24.22.1` (`.nvmrc`) y npm.
- Firebase CLI (`npm i -g firebase-tools`) y Java 21 para los emuladores.
- Docker, solo si vas a subir fotos en local (MinIO hace de R2).

## Desde un clon limpio hasta el sitio con datos

```bash
npm install
```

Variables de entorno (las plantillas no tienen secretos; genera cada secreto con `openssl rand -hex 32`):

```bash
cp packages/client/.env.example packages/client/.env.local
cp packages/functions/.env.example packages/functions/.env.local
```

Completa los dos archivos como explica [`docs/EMULATORS.md`](docs/EMULATORS.md) («Variables de entorno»). `BFF_INTERNAL_KEY` debe ser la misma en ambos.

En una terminal, los emuladores de Auth, Firestore y Functions:

```bash
npm run build -w @jf/functions && npm run emulators:be
```

En otra terminal, los datos de ejemplo (20 inmuebles, 3 servicios, Nosotros y los usuarios del panel) y el sitio:

```bash
npm run seed:catalog && npm run seed:admins
```

```bash
npm run dev -w @jf/client
```

Abre http://localhost:3000. El panel está en http://localhost:3000/es/admin.

Para subir fotos en local hace falta MinIO (hace de R2): su `docker-compose.yml` vive fuera del repo (ruta en `R2_COMPOSE_FILE`); luego `npm run r2:up && npm run r2:init`. Detalles en [`docs/EMULATORS.md`](docs/EMULATORS.md), «R2 local».

## Calidad

```bash
npm run lint && npm run format:check && npm run typecheck && npm test
```

- E2E sin backend: `npm run test:e2e -w @jf/client` (con los emuladores apagados).
- E2E con backend: emuladores limpios + `npm run seed:catalog`, luego `npm run test:e2e:backend -w @jf/client`.
- Rendimiento (presupuesto de bundles + Lighthouse móvil): `npm run perf:ci`, con los emuladores y el seed. Ver [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md).

El CI de GitHub corre los mismos 8 gates en cada PR hacia `dev`.

## Documentación

| Documento                                                    | Contenido                                       |
| ------------------------------------------------------------ | ----------------------------------------------- |
| [`docs/PRD.md`](docs/PRD.md), [`docs/TASKS.md`](docs/TASKS.md) | Requisitos, historias y criterios de aceptación |
| [`docs/TODOS.md`](docs/TODOS.md)                             | Estado del plan de desarrollo                   |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)               | Arquitectura general y BFF                      |
| [`docs/BACKEND-ARCHITECTURE.md`](docs/BACKEND-ARCHITECTURE.md) | Backend                                       |
| [`docs/DEVELOPMENT_GUIDE.md`](docs/DEVELOPMENT_GUIDE.md)     | Procedimientos para agregar endpoints y pruebas |
| [`docs/EMULATORS.md`](docs/EMULATORS.md)                     | Emuladores, puertos, R2 local y variables       |
| [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md)                 | Presupuestos de rendimiento y gates             |
| [`docs/DESIGN-SYSTEM.md`](docs/DESIGN-SYSTEM.md)             | Sistema de diseño                               |
| [`docs/DATABASE.md`](docs/DATABASE.md)                       | Colecciones de Firestore e índices              |
| [`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md)           | Login del panel, sesión y cabeceras internas    |
| [`docs/QA.md`](docs/QA.md)                                   | Estrategia de pruebas y gates de CI             |
| [`docs/DEFINITION-OF-DONE.md`](docs/DEFINITION-OF-DONE.md)   | Criterios de cierre                             |
| [`docs/DEPLOY.md`](docs/DEPLOY.md)                           | Despliegue a producción y paso al dominio       |
| [`docs/DELETE-PROPERTY-PURGE.md`](docs/DELETE-PROPERTY-PURGE.md) | Papelera: retención de 30 días, TTL y R2    |
