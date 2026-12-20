# Guía de Desarrollo — Procedimientos Estándar

> Checklist y pasos obligatorios para tareas recurrentes. Evita olvidos como no agregar rutas al catálogo.

---

## 1. Agregar endpoint al BFF (Next.js)

El catálogo de rutas del BFF (`packages/client/src/server/routes.ts`) **se genera** desde
`docs/openapi.bff.yaml` y no se edita a mano (lleva la cabecera «GENERADO … NO EDITAR A MANO»).
La spec es la fuente: primero el contrato, después el código.

### Checklist obligatorio

| ✅ Paso | Archivo | Acción |
|---------|---------|--------|
| 1 | `docs/openapi.bff.yaml` | Declarar la operación: método, ruta `/api/<x>`, esquemas y sesión (`security: session` o `security: []`). Por convención reenvía a `/api/v1/<x>`; si no, `x-bff-internal-path` con la ruta interna literal o `null` (la resuelve el BFF) |
| 2 | `npm run gen:routes -w @jf/client` | Regenera `src/server/routes.ts`. `gen:routes:check` (dentro de los tests de CI) falla si quedó desactualizado |
| 3 | `npm run build:types -w @jf/shared-types` | Regenera `src/api/bff.gen.d.ts` (y `backend.gen.d.ts`) |
| 4 | `packages/client/src/app/api/<x>/route.ts` | Route handler. Si solo reenvía: `bffRoute((request, ctx) => delegateToBackend(request, ctx))` de `@/server/bff-helper` (sesión, `X-Internal-Key`, `X-User-*` y errores estándar ya incluidos) |
| 5 | `packages/client/src/server/<lógica>.ts` + `.test.ts` | Solo si el handler tiene lógica propia: extraerla y probarla con vitest |
| 6 | `npm test -w @jf/client` y `npm run typecheck` | Verificar |
| 7 | `curl http://localhost:3000/api/<x>` | Probar con `npm run dev -w @jf/client` y los emuladores |

Una ruta que no está en la spec no existe: el Proxy (`src/proxy.ts`) responde 404/405 antes de
llegar al handler (D31, D32).

### Ejemplo: `src/app/api/about/route.ts`

```typescript
import { bffRoute, delegateToBackend } from '@/server/bff-helper';

export const GET = bffRoute((request, ctx) => delegateToBackend(request, ctx));
export const PUT = bffRoute((request, ctx) => delegateToBackend(request, ctx));
```

---

## 2. Agregar endpoint al Backend (Firebase Functions)

Todo el backend es **una sola** Cloud Function, `api` (`packages/functions/src/index.ts`), con
Express y arquitectura limpia (`docs/BACKEND-ARCHITECTURE.md`). Un endpoint nuevo **no** se
exporta como función aparte: se declara como ruta dentro de `api`.

### Checklist obligatorio

| ✅ Paso | Archivo | Acción |
|---------|---------|--------|
| 1 | `docs/openapi.backend.yaml` | Declarar la operación interna `/api/v1/<x>`. Si no llega por el BFF (webhook, sonda), `x-bff-exempt: '<motivo>'` |
| 2 | `src/application/use-cases/<dominio>/` | Caso de uso (sin Express ni Firestore) y su test |
| 3 | `src/application/ports/` + `src/infrastructure/` | Puerto y adaptador si hace falta un servicio nuevo; cablear en `src/application/buildUseCases.ts` |
| 4 | `src/presentation/schemas/` y `src/presentation/handlers/<dominio>/` | Validación Zod de la frontera y handler fino |
| 5 | `src/presentation/paths.ts` y `src/presentation/routes.ts` | Agregar el path a `API_PATHS` y la ruta con sus guards (`guardInternal`, identidad, rate limit con nombre `rate-…`) |
| 6 | `src/presentation/*.integration.test.ts` | Prueba HTTP con supertest contra `appBuilder` |
| 7 | `npm test`, `npm run build` y `npm run lint` en `@jf/functions` | Verificar |
| 8 | `curl http://127.0.0.1:5001/jf-propiedad-raiz/us-east4/api/api/v1/<x>` | Probar en el emulador (la primera `api` es el nombre de la función) |

Los cambios en `packages/functions`, `openapi.backend.yaml` o los campos de `shared-types`
necesitan la aprobación del responsable del backend.

---

## 3. Agregar modelo de datos a Firestore

### Checklist obligatorio

| ✅ Paso | Archivo | Acción |
|---------|---------|--------|
| 1 | `docs/DATABASE.md` | Documentar colección/documento, campos, enums, reglas |
| 2 | `packages/shared-types/src/models/<model>.d.ts` | Tipos TypeScript (`Translatable`, enums, etc.) |
| 3 | `firestore.rules` | Agregar `match /<colección>/{docId}` con reglas read/write |
| 4 | `firestore.indexes.json` | Agregar índices compuestos si hay queries con rangos/filtros |
| 5 | `docs/ARCHITECTURE.md` | Actualizar tabla de índices si cambió |
| 6 | Seed si aplica | Catálogo: `packages/functions/src/seed/catalog-data.ts` (`npm run seed:catalog`); usuarios del panel: `firestore-seed.js` (`npm run seed:admins`) |

---

## 4. Agregar autenticación/autorización a ruta

### BFF

La política de sesión se declara en la operación de `docs/openapi.bff.yaml` y `gen:routes` la lleva
al catálogo generado `src/server/routes.ts`, que queda así:

```typescript
{ method: 'GET', path: '/api/mi-ruta', auth: 'session', internalPath: '/api/v1/mi-ruta' },
```

**Valores de `auth`:**
- `'public'` — Sin sesión (ej. `/api/properties`, `/api/about`)
- `'session'` — Requiere cookie `__session` válida (JWT BFF)
- `'internal'` — Requiere `X-Internal-Key` (ej. `/api/revalidate`)

---

## 5. Actualizar OpenAPI (contratos)

### Archivos a tocar

| Archivo | Qué actualizar |
|---------|----------------|
| `docs/openapi.bff.yaml` | Esquema público (navegador ↔ BFF) |
| `docs/openapi.backend.yaml` | Esquema interno (BFF ↔ Functions) |
| `packages/shared-types/src/api/bff.gen.d.ts` | Generado con `npm run build:types -w @jf/shared-types` |
| `packages/shared-types/src/api/backend.gen.d.ts` | Ídem |
| `packages/client/src/server/routes.ts` | Generado con `npm run gen:routes -w @jf/client` |

> **Nota:** En este proyecto el contrato es la fuente de verdad. Código debe adaptarse al contrato, no al revés.

---

## 6. Checklist de verificación pre-commit / pre-push

```bash
# En raíz del monorepo
npm run lint        # ESLint todos los workspaces
npm run format:check # Prettier
npm run typecheck   # tsc --noEmit todos los workspaces
npm run test        # vitest todos los workspaces
npm run build       # Build todos los workspaces
```

---

## 7. Tests — Qué testear y dónde

| Tipo | Qué | Dónde | Herramienta |
|------|-----|-------|-------------|
| **Unit** | Lógica pura (`src/lib`, `src/server`, `src/i18n`) | `packages/client/src/**/*.test.ts` | vitest |
| **Unit** | Casos de uso, dominio y handlers | `packages/functions/src/**/*.test.ts` | vitest |
| **Integración HTTP** | Rutas, guards y contrato del backend | `packages/functions/src/presentation/*.integration.test.ts` | vitest + supertest |
| **E2E con backend** | Flujos contra emuladores y seed | `packages/client/e2e/**` (`npm run test:e2e:backend -w @jf/client`) | Playwright |
| **E2E** | Flujos completos en navegador | `packages/client/e2e/**/*.spec.ts` | Playwright |

**Regla:** los route handlers del BFF no se prueban directo con vitest (la cobertura solo mide `src/lib`, `src/server` y parte de `src/i18n`, ver `vitest.config.ts`). Si tienen lógica, se extrae a `src/server/` y se prueba ahí.

---

## 8. Flujo típico: nueva feature end-to-end

```mermaid
graph TD
    A[Definir contrato OpenAPI] --> B[Actualizar shared-types]
    B --> C[Backend: Functions + tests + build]
    C --> D[BFF: gen:routes + route handler + tests]
    D --> E[Front: componentes + hooks + i18n]
    E --> F[Firestore rules + indexes si aplica]
    F --> G[Seed de datos si aplica]
    G --> H[Probar local con emuladores]
    H --> I[CI: lint + typecheck + test + build]
```

---

## 9. Comandos útiles referencia rápida

```bash
# Emuladores con persistencia (datos en ~/.firebase/emulators/firestore-data)
npm run emulators
# Solo backend (Auth, Firestore, Functions), sin persistencia
npm run build -w @jf/functions && npm run emulators:be

# Datos de ejemplo y usuarios del panel
npm run seed:catalog && npm run seed:admins

# Health checks
curl http://localhost:3000/api/health                              # BFF (npm run dev -w @jf/client)
curl http://127.0.0.1:5001/jf-propiedad-raiz/us-east4/api/health  # Functions

# Tests
cd packages/client && npm run test
cd packages/functions && npm run test

# Build + lint + typecheck
cd packages/client && npm run build && npx tsc --noEmit
cd packages/functions && npm run build && npm run lint

# Ver logs
tail -f firestore-debug.log
tail -f firebase-debug.log
```

---

## 10. Errores comunes a evitar (anti-patterns)

| ❌ Error | ✅ Correcto |
|----------|-------------|
| Editar `src/server/routes.ts` a mano | Declarar la ruta en `openapi.bff.yaml` y correr `gen:routes` |
| Testear route handlers directo con vitest | Extraer lógica a `src/server/` y testear ahí |
| Cambiar código antes que contrato OpenAPI | Contrato primero → código después |
| Exportar una Cloud Function nueva por endpoint | Ruta nueva dentro de `api` (`paths.ts` + `routes.ts`) |
| Hardcodear URLs de Functions en cliente | Usar `FUNCTIONS_BASE_URL` env var |
| Commit sin `npm run typecheck` | CI falla si no compila |

---

## 11. Referencias de arquitectura

| Documento | Qué contiene |
|-----------|--------------|
| `docs/ARCHITECTURE.md` | Arquitectura completa, capas, contratos |
| `docs/DATABASE.md` | Esquema Firestore, índices, enums |
| `docs/AUTHENTICATION.md` | Flujos auth, sesiones, headers |
| `docs/DEVELOPMENT-PLAN.md` | MT, dependencias, olas, asignación |
| `docs/DEVELOPMENT_GUIDE.md` | **Este archivo** — procedimientos estándar |

---

*Actualizar este archivo cada vez que surja un nuevo procedimiento estándar.*