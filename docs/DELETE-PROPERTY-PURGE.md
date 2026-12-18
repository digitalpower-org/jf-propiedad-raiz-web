# Plan: retención y restauración tras `DELETE /api/v1/properties/{idOrSlug}`

**Rama:** `feat/property-delete-purge` (desde `dev` en `0c5342d`)
**Alcance:** retención de 30 días del inmueble eliminado: borrado del documento de Firestore por TTL y de los derivados de R2 por lifecycle, sin Cloud Scheduler.
**Fuentes:** código y documentación del repo + sesión de OpenCode `ses_d9e43d273ffe4KfDURiFd0xhSv` («Purga R2 al eliminar fotos de inmuebles», 2026-12-10/11).

---

## 1. Punto de partida (antes de los cambios propuestos)

| Pieza                   | Hoy                                                                                                                                                                               | Evidencia                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Handler DELETE          | Solo invoca el caso de uso y responde el `PropertyDetail`.                                                                                                                        | `packages/functions/src/presentation/handlers/properties/delete-property.ts`                               |
| Caso de uso             | `softDelete` + revalidación. No toca R2.                                                                                                                                          | `packages/functions/src/application/use-cases/properties/eliminar-property.ts`                             |
| Repositorio Firestore   | `softDelete` delega en `cambiarEstado`, que escribe **solo** `status = 'DELETED'` y `updatedAt` (string ISO).                                                                     | `packages/functions/src/infrastructure/properties/firestore-properties-repository.ts:777-810`              |
| Campo `deletedAt`       | No existe en `PropertyDto`, ni en la entidad `Property`, ni se escribe. En código solo aparece en el comentario generado del OpenAPI.                                             | `grep deletedAt` en `packages/` → solo `shared-types/src/api/backend.gen.d.ts:116`                         |
| Restauración (AC1.7.11) | Endpoint `POST /api/v1/properties/{idOrSlug}/restore`, caso de uso y repositorio implementados en backend (T10–T13). El cliente no lista `DELETED` ni tiene UI de restauración: pendiente de frontend (handoff §9). | `packages/functions/src/presentation/handlers/properties/restore-property.ts`; `packages/functions/src/application/use-cases/properties/restaurar-property.ts` |
| R2 derivados            | Se archivan en `softdeleted/<recurso>/<clave>` antes de borrar los originales; `deleteDerivados` solo limpia `derivados/` tras archivo completo y cambio a `DELETED`. | `packages/functions/src/infrastructure/media/r2-media-storage.ts`; `infrastructure/media/constants.ts` |
| Lifecycle R2            | `infra/r2/lifecycle.json` declara `pending/` (1 día) y `softdeleted/` (31 días); `scripts/r2-lifecycle.mjs` aplica la política con `--skip-softdeleted` pre-gate. | `infra/r2/lifecycle.json`; `scripts/r2-lifecycle.mjs`; `scripts/r2-init.sh` |
| Firestore TTL           | `firestore.indexes.json` declara `properties.expiresAt`, `rate_limits.expiresAt` y `consignment_email_notifications.expiresAt` con `"ttl": true`. El TTL no se ejecuta en el emulador. | `firestore.indexes.json` |
| Arquitectura            | «Tareas programadas: NO USADO (eliminado de v1)».                                                                                                                                 | `docs/ARCHITECTURE.md:18`; `docs/TASKS.md` AC6.2.4                                                         |
| Documentación           | Ya promete `deletedAt` y una «purga programada (diaria)» que borra documento + R2.                                                                                                | `docs/DATABASE.md:133,171`; `docs/TASKS.md:277-278`; `docs/openapi.backend.yaml:372-380`                   |

**Conclusión del estado actual:** la documentación describe un comportamiento que el código no implementa y que, además, choca con la decisión de no usar jobs programados.

---

## 2. Decisiones de la sesión que cambian el diseño

1. **Firestore:** si el archivo está completo, `expiresAt = deletedAt + 30 días` indica desde cuándo el documento es elegible para purga. Los borrados TTL requieren facturación habilitada y no entran en la cuota gratuita de borrados de documentos. Véanse las [cuotas de Firestore](https://firebase.google.com/docs/firestore/quotas).
2. **R2:** al pasar un inmueble a papelera se copian sus derivados a `softdeleted/`. La regla de lifecycle cuenta 31 días desde la copia de cada objeto: 30 días de retención y uno de margen. No se aplica a los originales de `derivados/`.
3. **Dos relojes independientes:** según la [documentación de TTL](https://firebase.google.com/docs/firestore/ttl), Firestore suele borrar el documento dentro de las 24 horas posteriores al vencimiento; no es un plazo máximo. R2 no espera a Firestore: el margen de un día no garantiza que los archivos existan mientras el documento siga en papelera.
4. **Sin job ni trigger de borrado:** el TTL puede disparar funciones de Firestore, pero este diseño no usa `onDelete`. El DELETE archiva mientras aún conoce las claves; la purga física queda a cargo de las dos políticas, sin Cloud Scheduler.

---

## 3. Lista de modificaciones a implementar

### 3.1 Firestore: escribir `deletedAt` y `expiresAt`

Archivo: `packages/functions/src/infrastructure/properties/firestore-properties-repository.ts`.

**Quién puede escribir.** DELETE, restore y el backfill con `--apply` adquieren el mismo bloqueo por inmueble. `acquireTransitionLock` resuelve el id o slug y, en una transacción sobre el documento actual, registra `transitionLockToken` y `transitionLockExpiresAt`. Si no existe el inmueble, la API responde 404. El plazo de 10 minutos es una **concesión de la aplicación**, no un campo TTL de Firestore: su vencimiento no borra el documento.

- **Antes de R2:** con bloqueo vigente, el titular valida su token y vencimiento y fija `transitionLockPhase='media'` en una transacción. Espera su confirmación antes de iniciar cualquier efecto en R2, incluidas copias y limpiezas. No se ejecutan operaciones de R2 dentro de la transacción.
- **Escritura o retorno idempotente:** `softDelete` y `restore` requieren `lockToken`. Dentro de la **misma transacción de Firestore** que escribe o decide devolver sin cambios, se relee el documento, se compara el token con `transitionLockToken` y se comprueba que `transitionLockExpiresAt` sigue en el futuro. Token ajeno o vencido: 409 `CONFLICT`, sin escritura de estado ni retorno de éxito. No basta comprobar una instantánea anterior ni validar el token antes de entrar en la transacción.
- **Contención y vencimiento:** un bloqueo vigente da 409 al competidor. Si vence antes de entrar en `media`, se puede readquirir transaccionalmente. Si vence en `media`, nadie lo toma automáticamente: el titular no inicia más operaciones y las nuevas transiciones reciben 409 hasta la conciliación manual. Un timeout no prueba que R2 haya dejado de ejecutar la solicitud.
- **Liberación:** verificar el token en la transacción que retira los campos del bloqueo. Solo liberar cuando no queden operaciones pendientes ni resultados ambiguos; no liberar incondicionalmente en `finally`. Para conciliar un bloqueo vencido en `media`, primero confirmar que el trabajador anterior se detuvo, que terminaron las solicitudes R2 de resultado incierto y que se comprobó el estado de las claves en ambos prefijos. Solo entonces retirar el bloqueo si aún coincide el token. Una liberación tardía nunca borra el bloqueo de otro titular.

**Qué puede cambiar.** `deletedAt` y `expiresAt` se guardan como `Timestamp`; `updatedAt` conserva el formato ISO. Centralizar los 30 días en `RETENCION_PROPIEDAD_DIAS`. El detalle (`PropertyDto`/`PropertyDetail`) no expone campos internos; el listado admin sí puede exponer `expiresAt` (§9.1).

El PUT que incluya `fotos` o `panoramas`, incluso para vaciarlos, verifica estado y bloqueo dentro de la transacción de edición. Con el bloqueo ocupado o el inmueble en `DELETED`, devuelve 409 aunque coincida `updatedAt`; no cambia las claves que DELETE está archivando. Si la edición confirma primero, se archiva la nueva lista.

| Operación y estado actual                                                | Resultado en Firestore                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DELETE desde `ACTIVE` o `HIDDEN`, incluso tras un restore                | `DELETED`, `deletedAt` de esta eliminación, `updatedAt` actual y, si el archivo está completo, `expiresAt = deletedAt + 30 días`. Una lista sin claves está completa.                                                                                                                       |
| Reintento sobre `DELETED` con fecha y archivo verificado completo        | 200 sin reescribir `deletedAt`, `expiresAt` ni `updatedAt`. La presencia de una fecha por sí sola no autoriza el retorno temprano.                                                                                                                                                          |
| Falta una clave referenciada en ambos prefijos                           | Dejar `DELETED` **sin `expiresAt`**. Eliminar el campo aunque ya tuviera fecha, incluso vencida, si el documento aún existe. Conservar `deletedAt` si ya estaba eliminado; no limpiar ningún objeto (§3.2).                                                                                 |
| `DELETED` legado sin `expiresAt`, una vez recuperado el archivo completo | Usar el `deletedAt` histórico normalizado (o la fecha actual si no existe fecha válida). Calcular la expiración desde ese `deletedAt`, no desde la reparación (§3.4.1).                                                                                                                     |
| `activate` o `hide` sobre `DELETED` o con bloqueo ocupado                | 409 sin modificar estado ni retención. Comprobar estado y bloqueo en la misma transacción que cambia el estado.                                                                                                                                                                             |
| `restore`                                                                | Solo restore puede sacar un `DELETED` de la papelera: tras recuperar los derivados, pasar a `HIDDEN` y eliminar `deletedAt` y `expiresAt` en la misma escritura. Si ya era `ACTIVE` o `HIDDEN`, conservar ese estado sin tocar R2; retirar solo campos de retención residuales, si existen. |

### 3.2 R2: archivar derivados en `softdeleted/` antes de borrarlos

1. Adquirir el bloqueo de §3.1. A partir del inmueble bloqueado, reunir **todas** las claves de `fotos[].derivados[]` y `panoramas[].derivados[]`. Si no hay claves, no se llama a R2. Si las hay, confirmar la fase `media` antes de copiar o borrar.
2. **Eliminación nueva desde `ACTIVE`/`HIDDEN`:** copiar los originales actuales de `derivados/<recurso>/<clave>` a `softdeleted/<recurso>/<clave>`, sobrescribiendo cualquier archivo residual. Esto también vale después de restaurar y volver a eliminar: los 31 días de la copia corresponden a la nueva eliminación. Un archivo de una eliminación anterior no sustituye al original actual.
3. **Reintento sobre `DELETED`:** con `expiresAt`, reutilizar los archivos de esta eliminación sin renovar las fechas; si falta un destino y existe el original, reconstruir solo ese destino. Sin `expiresAt`, seguir §3.4.1: una copia residual sin original verificable no basta para acreditar el archivo. Distinguir una clave ausente o sin fuente verificable de un error de acceso o una copia de resultado desconocido.
4. Invocar `softDelete` con el token obligatorio y el resultado de fotos **y** panoramas (§3.1); después de confirmar el cambio, revalidar `propiedades`. Si hay un solo faltante, registrar las claves para reparación, dejar el documento sin `expiresAt` y **omitir toda limpieza destructiva**, incluso la de otros recursos ya archivados. Los originales que quedan son material de reparación.
5. Solo con el archivo completo y la escritura confirmada, borrar los originales de `derivados/` bajo el bloqueo, comprobando su vigencia antes de cada limpieza. Un fallo de borrado confirmado se registra para conciliación y no deshace el DELETE. Si falla el archivo antes de `softDelete`, no cambiar el estado ni borrar originales. Si un resultado es incierto, detener el flujo y conservar el bloqueo según §3.1.

**Restore sigue el orden inverso.** Para un `DELETED` con medios, exigir un archivo acreditado de este ciclo: si no tiene `expiresAt`, primero debe completarse la reparación de §3.4.1. Verificar fotos y panoramas antes de copiar a `derivados/`. Solo cuando se confirmen las copias, llamar a `restore` con el token; tras el commit a `HIDDEN`, revalidar y limpiar `softdeleted/`. Un archivo necesario ausente o sin acreditar da 409 sin cambiar el estado ni las fechas ni borrar objetos. Un DELETE posterior que confirme el archivo parcial retira el vencimiento (§3.1). Si ya no existe el documento, responder 404.

Archivos:

| Archivo                                                                        | Cambio                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/functions/src/infrastructure/media/constants.ts`                     | Añadir `R2_PREFIX_SOFTDELETED = 'softdeleted/'`.                                                                                                                                                                |
| `packages/functions/src/infrastructure/storage/r2-storage.ts`                  | Añadir `copy(sourceKey, destKey)` con `CopyObjectCommand` y exportarlo.                                                                                                                                         |
| `packages/functions/src/infrastructure/media/r2-media-storage.ts`              | Distinguir archivo nuevo de reintento en `archivarDerivados`; devolver `faltantes` por clave. Añadir `restaurarDerivados` y `purgarDerivadosArchivados`; distinguir ausencia confirmada de otros errores de R2. |
| `packages/functions/src/application/ports/media-storage.ts`                    | Declarar `archivarDerivados` (con `faltantes`), `restaurarDerivados` y `purgarDerivadosArchivados`.                                                                                                             |
| `packages/functions/src/application/use-cases/properties/eliminar-property.ts` | Inyectar `MediaStorage`; coordinar bloqueo, archivo, transacción y revalidación. Con faltantes, retirar `expiresAt` y saltar la limpieza completa.                                                              |
| `packages/functions/src/application/buildUseCases.ts`                          | Pasar `ports.mediaStorage` a `new EliminarPropertyUseCase(...)` (hoy no lo recibe).                                                                                                                             |

Notas:

- No se necesita listar el bucket: las claves están en el documento del inmueble.
- `softdeleted/<recurso>/<clave>` conserva el `recurso` y la `clave`; así una restauración futura puede copiar de vuelta a `derivados/`.
- `deleteDerivados` sigue siendo el borrado duro de Servicios y Nosotros; en inmuebles solo limpia `derivados/` después de confirmar el archivo completo y el cambio a `DELETED`.

### 3.3 `firestore.indexes.json`: política TTL explícita

Añadir en `fieldOverrides`:

```json
{
  "collectionGroup": "properties",
  "fieldPath": "expiresAt",
  "ttl": true,
  "indexes": []
}
```

`ttl: true` declara la política; `indexes: []` solo desactiva la indexación del campo. La ausencia de `ttl` en las entradas de `rate_limits` y `consignment_email_notifications` no prueba que sus políticas estén inactivas en producción: consultar su estado con `gcloud firestore fields ttls list`. Son independientes de la retención de inmuebles.

Preparar el archivo no habilita el TTL. Verificarlo en **staging**; el emulador no ejecuta la purga por tiempo. No desplegar en producción un archivo de índices que habilite `properties.expiresAt` antes de D14 (§7).

### 3.4 R2: archivo de política y aplicación

**Sí conviene crear un archivo en el proyecto**, aunque la política viva en el bucket y no la despliegue Firebase:

- Sin artefacto, la regla solo existe en el dashboard de Cloudflare: se pierde, no se revisa y no se replica en local.
- El repo ya tiene el patrón `infra/r2/cors.xml` + `scripts/r2-init.sh` para R2 local; el lifecycle debe seguir el mismo camino.

Propuesta:

| Archivo                    | Contenido                                                                                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `infra/r2/lifecycle.json`  | Política declarativa completa del bucket: `pending/` expira en 1 día y `softdeleted/` expira en 31 días (30 + 1 de gracia). Incluir ambas reglas porque `PutBucketLifecycleConfiguration` reemplaza la política entera.                                      |
| `scripts/r2-lifecycle.mjs` | Aplicar la política con el SDK del proyecto (`@aws-sdk/client-s3`, `PutBucketLifecycleConfigurationCommand`) usando `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`. Idempotente; `--skip-softdeleted` excluye la regla de papelera. |
| `package.json`             | Script `r2:lifecycle` para ejecutar el anterior.                                                                                                                                                                                                             |
| `scripts/r2-init.sh`       | En local, añadir la regla `softdeleted/` a 31 días (hoy solo crea `pending/` a 1 día).                                                                                                                                                                       |
| `docs/DEPLOY.md` §3.10     | Añadir «Lifecycle `softdeleted/` a 31 días» junto a la regla de `pending/` y el comando de aplicación.                                                                                                                                                       |
| `docs/EMULATORS.md`        | Añadir `softdeleted/` a la tabla de lifecycle local.                                                                                                                                                                                                         |

Forma de la regla (S3/R2): `Filter: { Prefix: 'softdeleted/' }` y `Expiration: { Days: 31 }`. No aplicar lifecycle a `derivados/`.

**D14 protege ambas políticas:** hasta verificar restore en staging y desplegar y verificar la UI de Papelera, mantener inactivos en producción tanto el lifecycle de `softdeleted/` como el TTL de `properties.expiresAt`. La regla existente de `pending/` puede seguir activa; no hace falta reaplicarla. El orden de despliegue está en §7.

### 3.4.1 Backfill de `DELETED` legados

El backfill recupera documentos `DELETED` sin `expiresAt` cuyos derivados pueden seguir en `derivados/`. Es una recuperación de una eliminación histórica, no una nueva eliminación.

1. **Dry-run (sin `--apply`):** leer documentos y claves para informar; cero escrituras en Firestore o R2, ni siquiera para adquirir bloqueos.
2. **Con `--apply`:** el escaneo solo identifica candidatos. Al adquirir el mismo bloqueo de §3.1, releer el documento y comprobar transaccionalmente que sigue `DELETED` y sin `expiresAt`; si cambió, omitirlo sin tocar R2. Un bloqueo ocupado o vencido en `media` es un conflicto, no un permiso para continuar.
3. Con medios, confirmar `transitionLockPhase='media'` antes de tocar R2. Copiar cada original verificado a `softdeleted/`, incluso si existe un destino residual. Si solo existe el archivo, conservarlo sin asumir que pertenece a esta eliminación: reportar «sin fuente verificable» para reparación manual. Antes de fijar las fechas comprobar en la misma transacción token, vigencia, `status = 'DELETED'` y ausencia de `expiresAt`. Si ya no es candidato, no fijar fechas ni limpiar originales.
4. Si el archivo está completo (incluida la lista vacía), normalizar `deletedAt` histórico a `Timestamp`; usar la fecha actual solo si no hay una válida. Fijar `expiresAt = deletedAt + 30 días`, aunque ya haya vencido. Solo después de confirmar la escritura se pueden limpiar los originales. Si falta una clave en ambos prefijos, reportarla, conservar **todos** los originales y dejar `DELETED` sin expiración para reparación manual. Reparar y verificar el archivo antes de reanudar; no conceder otros 30 días desde la reparación.
5. Aplicar las mismas reglas de limpieza, conciliación y liberación que en DELETE. Informar `escaneados`, `archivados`, `actualizados`, `faltantes`, `yaVigentes`, `cambiados`, `ocupados` y `errores`. El backfill omite los documentos con fecha; un DELETE que verifique que el archivo es parcial retira esa fecha.

### 3.5 Documentación y contratos

| Archivo                                                              | Acción           | Detalle                                                                                                                                                                                                            |
| -------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/openapi.backend.yaml` (`DELETE /api/v1/properties/{idOrSlug}`) | Modificar        | 200 idempotente; `deletedAt` al eliminar y `expiresAt` a 30 días solo con archivo completo. Con faltantes, sin fecha ni limpieza. 409 por conflicto de transición. TTL y lifecycle son asíncronos.                 |
| `docs/openapi.bff.yaml` (`DELETE /api/properties/{idOrSlug}`)        | Handoff frontend | Reflejar la retención y los errores del backend en el cambio posterior de §9.                                                                                                                                      |
| `docs/DATABASE.md` §9                                                | Modificar        | Sustituir «purga programada/diaria» por TTL de Firestore sobre `expiresAt` + lifecycle de R2 sobre `softdeleted/`.                                                                                                 |
| `docs/DATABASE.md` tabla de campos                                   | Agregar          | `expiresAt` (`Timestamp` opcional, solo escritura del sistema): `deletedAt + 30 días`; sin ese campo, el documento no es elegible para TTL.                                                                        |
| `docs/DATABASE.md` `deletedAt`                                       | Modificar        | Fecha de la eliminación vigente, no de su último reintento. Se borra al restaurar. El borrado físico depende de `expiresAt`.                                                                                       |
| `docs/DATABASE.md` «Política TTL»                                    | Agregar          | Documentar que se declara con `fieldOverrides` + `ttl: true` en `firestore.indexes.json`, y que el emulador no la ejecuta.                                                                                         |
| `docs/TASKS.md` AC1.7.10                                             | Modificar        | `DELETED` fija `deletedAt`; solo el archivo completo admite `expiresAt`. Firestore purga el documento por TTL y R2 los archivos por lifecycle; los reintentos no prolongan la retención y `codigo` no se reasigna. |
| `docs/TASKS.md` AC1.7.11                                             | Modificar        | Mientras existan documento y archivo completo, restore recupera los derivados, pasa a `HIDDEN` y retira la retención. Documentar 404 si no existe el documento y 409 por bloqueo o por archivos faltantes.         |
| `docs/TASKS.md` AC4.1.1                                              | Modificar        | La «Papelera» con «días que faltan para su purga» debe calcularse desde `expiresAt`; hoy no existe en el cliente.                                                                                                  |
| `docs/TASKS.md` US1.7                                                | Modificar        | «papelera con purga a los 30 días» → «papelera con retención de 30 días (TTL + lifecycle)».                                                                                                                        |
| `docs/BACKEND-ARCHITECTURE.md`                                       | Modificar        | Documentar archivo, restauración y limpieza en `MediaStorage`, el prefijo `softdeleted/` y el bloqueo transaccional. No hay job de purga.                                                                          |
| `docs/DEPLOY.md`                                                     | Modificar        | Documentar D14 antes de aplicar TTL o lifecycle de papelera en producción, y la verificación de ambas políticas (§7).                                                                                              |
| `packages/shared-types/src/api/backend.gen.d.ts` y `bff.gen.d.ts`    | Regenerar        | `npm run build:types -w @jf/shared-types` tras editar los OpenAPI.                                                                                                                                                 |

El path `POST /api/v1/properties/{idOrSlug}/restore` se añade al OpenAPI backend con `x-bff-exempt: 'El BFF se añade en el handoff frontend (AC4.1.1).'` mientras no exista la ruta BFF. `gen:routes:check` falla si una ruta BFF apunta a una operación exenta; al crear la ruta del handoff, retirar el marcador y regenerar. El restore documenta 409 si faltan derivados o si otra transición tiene el lock.

### 3.6 Tests

| Archivo                                                             | Caso                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `infrastructure/properties/firestore-properties-repository.test.ts` | Para `softDelete` y `restore`, cambiar el token o vencer la concesión antes de la transacción, incluso en un retorno idempotente: 409, sin escritura de estado. Forzar una carrera entre DELETE y `activate`/`hide`: si el estado ya es `DELETED`, 409 sin retirar la retención. Restore repetido sobre `ACTIVE` o `HIDDEN` conserva el estado. |
| `application/use-cases/properties/eliminar-property.test.ts`        | Lista vacía: cero llamadas R2 y expiración a 30 días. Con una foto válida y un panorama ausente en ambos prefijos: `DELETED`, ningún `expiresAt` (también si ya había vencido) y cero limpiezas para ambos recursos. Solo limpiar tras confirmar archivo completo y escritura. Verificar el conflicto con restore según §9.7.                   |
| `application/use-cases/properties/restaurar-property.test.ts`       | Faltante real: 409, sin purga de archivos ni cambio de estado o fechas; documento inexistente: 404. Con archivo completo: 200, originales recuperados antes del paso a `HIDDEN`; sin R2 si ya era visible u oculto.                                                                                                                             |
| `infrastructure/media/r2-media-storage.test.ts`                     | Borrar, restaurar y volver a borrar con un archivo residual: la copia nueva procede del original actual. Un reintento sobre `DELETED` completo no recopia ni renueva fechas. Diferenciar lista vacía, ausencia en ambos prefijos y error de R2.                                                                                                 |
| `infrastructure/storage/r2-storage.test.ts`                         | `copy` envía `CopySource`/`Key` correctos y propaga errores.                                                                                                                                                                                                                                                                                    |
| `application/buildUseCases.test.ts`                                 | `EliminarPropertyUseCase` recibe `mediaStorage`.                                                                                                                                                                                                                                                                                                |
| `presentation/properties-revalidation.integration.test.ts`          | El DELETE sigue respondiendo 200 y revalidando, ahora con el archivo R2 simulado.                                                                                                                                                                                                                                                               |

Casos transversales de QA:

- **Concesión:** vencerla antes de `media` y comprobar que otro titular puede adquirirla; el token anterior no puede escribir ni liberar. Repetir con una copia o un borrado R2 en curso, después de confirmar `media`: incluso pasados 10 minutos, DELETE, restore y backfill siguen en conflicto. Simular un timeout: el bloqueo permanece hasta detener al trabajador, resolver la solicitud y comprobar los objetos (§3.1).
- **Backfill:** comparar documentos y objetos antes y después del dry-run: deben ser idénticos. Entre el escaneo y `--apply`, restaurar un candidato y asignar expiración a otro: ninguno debe alterarse. Para un legado completo, comprobar `deletedAt + 30 días`; para uno con un faltante, comprobar ausencia de fecha y conservación de todos los originales.

Comandos de verificación del futuro cambio backend: `npm test -w @jf/functions`, `npm run typecheck`, `npm run lint`, y `node scripts/check-ac-coverage.mjs` si se tocan ACs.

---

## 4. Agregar / quitar / modificar respecto a la documentación actual

### Agregar

- Campo `expiresAt` (`Timestamp`) en `properties` y su entrada TTL con `"ttl": true`.
- Prefijo R2 `softdeleted/<recurso>/` y regla lifecycle de 31 días (30 + 1 de gracia).
- Artefacto `infra/r2/lifecycle.json` + aplicación (local y producción).
- Requisito de idempotencia del DELETE (no reiniciar la retención).
- Limpieza de `deletedAt`/`expiresAt` al salir de `DELETED` (restauración).
- Facturación de borrados TTL y plazos independientes de Firestore y R2 (§2).
- Nota de que el emulador no ejecuta TTL ni el lifecycle de producción.

### Modificar

- «Purga programada (diaria)» → TTL de Firestore + lifecycle de R2, sin Cloud Scheduler.
- AC1.7.10 y la descripción del DELETE en ambos OpenAPI.
- Descripción de `deletedAt` (ya no es el disparador; el disparador es `expiresAt`).
- AC1.7.11: la restauración exige limpiar `expiresAt` y mover los derivados de vuelta.
- AC4.1.1: «días para la purga» se calculan desde `expiresAt`.

### Quitar

- Toda referencia a una purga diaria/programada o a una Cloud Function de purga.
- La idea de que `fieldOverrides` con `indexes: []` basta para activar TTL.
- Cualquier promesa de restauración con fotos intactas si no se implementa el movimiento inverso de R2.

---

## 5. Riesgos y decisiones abiertas

1. **Tipo del campo TTL:** `expiresAt` como string ISO no expira; debe ser `Timestamp`. Es el error más fácil de cometer porque el resto de fechas del repo son strings.
2. **Restauración tras el vencimiento:** `expiresAt` no es una orden de ocultar la fila. Firestore puede conservar el documento aunque R2 ya no tenga los archivos. El backend decide entre restaurar, 409 por faltantes y 404 si ya no hay documento.
3. **Legados:** al recuperar un `deletedAt` de hace más de 30 días, la expiración resultante ya está en el pasado. Revisar esos casos antes de activar las políticas.
4. **Exposición pública de `softdeleted/`:** si el bucket es público (`r2.dev`/dominio), un archivo puede seguir accesible por URL mientras exista. Las claves son UUID y el sitio ya no las referencia, pero conviene decidir si se restringe el prefijo.
5. **Fallo parcial de R2:** un fallo de limpieza confirmado puede dejar duplicados. Un resultado incierto puede seguir modificando objetos; por eso no basta con esperar 10 minutos para desbloquear el inmueble (§3.1).
6. **Doble DELETE:** una operación concurrente recibe 409. Un reintento posterior sobre el archivo completo no renueva las fechas ni de Firestore ni de R2.
7. **«Papelera» del panel:** sin una UI operativa el administrador no puede recuperar el inmueble. D14 impide activar cualquiera de las dos purgas de papelera antes de disponer de ese recorrido.

---

## 6. Fuera de alcance de este plan

- **AC4.2.7** (purgar derivados al quitar una foto individual en `PUT /api/v1/properties/{idOrSlug}`): mismo patrón de `MediaStorage`, pero es otro caso de uso; no se toca aquí salvo que se decida reutilizar el archivado.
- Migrar Servicios y Nosotros de borrado duro a `softdeleted/`.
- Job programado, Cloud Scheduler o Cloud Function `onDelete`: este diseño no usa un trigger de borrado.

---

## 7. Orden sugerido de implementación

1. Preparar las constantes, la copia R2, las operaciones de archivo y recuperación y el protocolo transaccional de §3.1. Cubrir DELETE, restore y las guardias de activar/ocultar con los casos de §3.6.
2. Integrar ambos casos de uso en `buildUseCases`, el listado admin y el backfill. Actualizar los contratos backend, regenerar tipos y documentar los cambios en `DATABASE.md`, `TASKS.md`, `BACKEND-ARCHITECTURE.md`, `DEPLOY.md` y `EMULATORS.md`. El BFF queda para §9.
3. Preparar `firestore.indexes.json`, `infra/r2/lifecycle.json` y los scripts. Ejecutar tests, typecheck, lint y QA de transiciones con emuladores y MinIO. Validar las políticas en staging, con proyecto y bucket explícitos; no esperar el TTL en el emulador.
4. **Producción antes de D14:** puede desplegarse el backend sin activar políticas de papelera. Mantener desactivados `properties.expiresAt` y el lifecycle de `softdeleted/`; no desplegar índices que habiliten ese TTL ni aplicar la política completa del bucket. `pending/` puede seguir como está. Revisar el dry-run del backfill, los faltantes y las fechas históricas antes de autorizar `--apply` (§3.4.1).
5. **D14:** verificar en staging la restauración completa (Firestore y R2) **y** confirmar que la UI de Papelera está desplegada y verificada en producción. Si falta una condición, no activar ninguna de las dos purgas.
6. **Solo después de D14:** confirmar la facturación y los destinos de producción. Desplegar el TTL con `firebase deploy --only firestore:indexes --project <proyecto-produccion>` y comprobar `properties.expiresAt` con `gcloud firestore fields ttls list --project <proyecto-produccion>`. Aplicar `npm run r2:lifecycle` al bucket de producción y leer la política resultante: `pending/` a 1 día, `softdeleted/` a 31 y ninguna expiración sobre `derivados/`.

---

## 8. Respuesta directa: ¿hay que crear un archivo para la política de R2?

**No para que Cloudflare la aplique** (la regla se configura en el bucket), **sí para que el proyecto la conserve y la replique**. Versionar `infra/r2/lifecycle.json` con las reglas de `pending/` (1 día) y `softdeleted/` (31 días), como se hace con `infra/r2/cors.xml`. `scripts/r2-init.sh` replica las reglas en local; la aplicación en producción sigue §7, después de D14.

---

## 9. Handoff para el desarrollador frontend

> **Estado (2026-12-15): implementado en el PR #196** (`feat/papelera-panel`), siguiendo esta sección. Diferencias con lo propuesto:
>
> - **Mensajes de 404/409 (§9.1, §9.4):** no se muestra el texto del servidor tal cual, porque es técnico («Lease vencido», «Token inválido», «La transición requiere conciliación») y AC5.4.11 lo prohíbe en el panel. `mensajePapelera` (`packages/client/src/lib/mensajes-panel.ts`) lo traduce: 404 → «ya no existe»; 409 con «derivado archivado» → «faltan algunas de sus fotos archivadas»; cualquier otro 409 → «tiene otra operación en curso». Como el 409 de archivos faltantes comparte el código `CONFLICT`, la distinción depende de ese texto; si cambia, conviene un código propio (p. ej. `MEDIA_ARCHIVE_INCOMPLETE`).
> - **Sin columna «En papelera» (§9.4):** §9.3 pide no exponer `deletedAt`, así que la tabla muestra código, título, operación, días restantes y «Restaurar».
> - **Días restantes vencidos:** se muestran como «Pendiente de borrado» (en lugar de «Pendiente de purga»), en lenguaje del admin.
>
> QA manual hecho con emuladores + MinIO (§9.7, pasos 1–3 y 7): eliminar JF-0001 movió sus 12 derivados a `softdeleted/`, la papelera lo mostró con 30 días y restaurar lo devolvió `HIDDEN` con sus derivados en `derivados/`. Los pasos 4–6 y 9–10 (reintentos, archivo parcial, concurrencia) están cubiertos por pruebas unitarias del panel y del backend, no a mano.

**Objetivo del cambio frontend posterior:** llevar a `packages/client` la «Papelera», la restauración y el aviso de 30 días. Esta sección entrega el contrato y los casos de QA; **no implementa UI ni BFF**. El cambio frontend tampoco modifica Functions, índices, lifecycle ni scripts de infraestructura. El marcador `x-bff-exempt` del OpenAPI backend se retirará cuando se cree la ruta BFF.

**Dependencia:** T10-T13 del plan `.omo/plans/property-delete-purge.md` mergeados. Si todavía no están, mockear el contrato de §9.1 y alinear nombres/tipos al integrar. No implementar una segunda API ni una purga programada en el cliente.

### 9.1 Contrato backend que consume el cliente

| Operación       | Ruta                                          | Respuesta                                                                                          | Errores / notas                                                                                                 |
| --------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Listado normal  | `GET /api/v1/admin/properties?status=all`     | `data.items` solo con `ACTIVE` y `HIDDEN`; paginación por `data.nextCursor`.                       | Sin cambios de autenticación.                                                                                   |
| Papelera        | `GET /api/v1/admin/properties?status=deleted` | La misma respuesta paginada, con `data.items` solo de `DELETED`.                                   | `expiresAt` es una fecha ISO 8601 opcional; el servidor omite el campo cuando no hay vencimiento.               |
| Restaurar       | `POST /api/v1/properties/{idOrSlug}/restore`  | 200 `PropertyDetail`: de `DELETED` a `HIDDEN`; si ya era `ACTIVE` o `HIDDEN`, conserva ese estado. | 404 `PROPERTY_NOT_FOUND`; 409 `CONFLICT` por bloqueo, conciliación pendiente o archivo incompleto; 401/403/429. |
| Eliminar        | `DELETE /api/v1/properties/{idOrSlug}`        | 200 `PropertyDetail`; reintento idempotente sobre archivo completo.                                | 409 `CONFLICT` por transición concurrente o pendiente de conciliación; 404 si el documento ya no existe.        |
| Activar/ocultar | `POST .../activate`, `POST .../hide`          | 200                                                                                                | 409 `CONFLICT` si está `DELETED` o el bloqueo está ocupado. La Papelera no ofrece estas acciones.               |

`AdminPropertyListItem` relevante:

```ts
interface AdminPropertyListItem {
  // ...campos existentes
  status: 'ACTIVE' | 'HIDDEN' | 'DELETED';
  expiresAt?: string; // ISO 8601 si hay vencimiento
}
```

Reglas de negocio que el cliente debe respetar:

- `status=all` **excluye** `DELETED`; la papelera es una consulta aparte.
- Una fecha vencida no prueba que se haya purgado el documento; que el documento exista tampoco prueba que sus archivos estén disponibles. El cliente no decide si se puede restaurar a partir del reloj.
- Restaurar es idempotente: si el inmueble ya no está `DELETED`, responde 200, conserva el estado actual y no toca archivos.
- **409 en DELETE o restore:** mostrar el mensaje del servidor y refrescar ambos listados. Puede haber otra transición o una conciliación pendiente; no anunciar archivos faltantes salvo que esa sea la causa informada. No reintentar en bucle ni fijar de antemano en qué pestaña quedará la fila.
- **404 en DELETE o restore:** la fila estaba desactualizada. Mostrar el mensaje del servidor y refrescar los listados para retirar la fila que ya no existe.
- No hay endpoint de purga manual ni de restauración masiva.

BFF previsto para el cambio frontend en `packages/client`:

- `packages/client/src/app/api/properties/[idOrSlug]/restore/route.ts`: copiar el patrón de `activate/route.ts` (`bffRoute` + `delegateToBackend`), con `export const POST`.
- Verificar que `GET /api/admin/properties` reenvía `status=deleted` al backend; si el handler actual descarta query params, corregirlo.
- Actualizar `docs/openapi.bff.yaml`: ruta de restore, enum `active|hidden|deleted|all`, `AdminPropertyListItem` con `status` y `expiresAt` opcional, 409 en DELETE/restore y en activate/hide. Regenerar los tipos BFF.
- Al crear `restore/route.ts`, retirar `x-bff-exempt` del POST en `docs/openapi.backend.yaml` y ejecutar `npm run gen:routes -w @jf/client`; `gen:routes:check` falla si la ruta BFF apunta a una operación exenta.

### 9.2 Archivos a tocar

| Archivo                                                              | Cambio                                                                                                         |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `packages/client/src/lib/admin-propiedades.ts`                       | Añadir `DELETED`, `expiresAt`, `listarInmueblesAdmin(estado)` y `restaurarInmueble(id)`.                       |
| `packages/client/src/components/admin/AdminPropiedades.tsx`          | Pestañas «Inmuebles»/«Papelera», tabla de papelera, días restantes, modal de restore, invalidación de queries. |
| `packages/client/src/components/admin/AdminPropiedades.module.css`   | Solo si la tabla/pestañas necesitan ajustes de layout.                                                         |
| `packages/client/src/components/admin/InmuebleForm.tsx`              | Texto del modal de eliminación con el aviso de 30 días.                                                        |
| `packages/client/src/app/api/properties/[idOrSlug]/restore/route.ts` | Nueva ruta BFF `POST`.                                                                                         |
| `packages/client/src/lib/admin-propiedades.test.ts`                  | Query `status=deleted`, restore y errores.                                                                     |
| `packages/client/src/components/admin/AdminPropiedades.test.tsx`     | Pestañas, días, restore, invalidación y acciones normales intactas.                                            |
| `packages/client/src/components/admin/InmuebleForm.test.tsx`         | Texto del aviso de 30 días.                                                                                    |
| `docs/openapi.bff.yaml`                                              | Contrato BFF de restore y listado `deleted`.                                                                   |
| `docs/openapi.backend.yaml`                                          | Retirar `x-bff-exempt` del POST de restore al crear la ruta BFF (coordinado con backend).                      |

### 9.3 Capa de datos

```ts
export type EstadoInmuebleAdmin = 'ACTIVE' | 'HIDDEN' | 'DELETED';

export interface InmuebleAdmin {
  // ...campos existentes
  readonly status: EstadoInmuebleAdmin;
  readonly expiresAt?: string;
}

export async function listarInmueblesAdmin(
  estado: 'all' | 'deleted' = 'all',
): Promise<readonly InmuebleAdmin[]>;

export async function restaurarInmueble(id: string): Promise<void>;
```

- `listarInmueblesAdmin('deleted')` envía `status=deleted`; `'all'` mantiene el comportamiento actual y sigue el cursor si existe.
- `restaurarInmueble(id)` hace `POST /api/properties/${encodeURIComponent(id)}/restore` contra el BFF, no contra el backend directo. Tanto restore como DELETE deben propagar el estado HTTP y el mensaje del backend.
- No añadir `deletedAt` a la interfaz: el cliente solo necesita `expiresAt` para los días restantes.
- Si `expiresAt` es `null` o no viene, mostrar un guion, sin inventar una fecha. Puede tratarse de un legado o de un inmueble pendiente de reparación.

### 9.4 UI y comportamiento

**Pestañas**

- `Tabs` de Mantine con «Inmuebles» y «Papelera».
- Claves de query: `['admin','inmuebles','all']` y `['admin','inmuebles','deleted']`.
- La query de papelera se habilita solo cuando la pestaña está activa (`enabled`), para no pedirla siempre.
- La pestaña «Inmuebles» conserva la tabla, filtros, activar/ocultar y eliminación actuales.
- La pestaña «Papelera» no muestra activar/ocultar; solo restaurar.

**Tabla de papelera**

Columnas mínimas: Código, Título, Operación, «En papelera», «Días restantes», Acción.

- Con una fecha ISO válida y futura, calcular los días restantes según el reloj local y redondear hacia arriba. Si falta la fecha, es `null` o no se puede interpretar, mostrar un guion.
- Con una fecha vencida, mostrar «Pendiente de purga» sin deshabilitar restaurar por ese motivo. El cálculo es orientativo; el backend decide el resultado.

**Restaurar**

- Botón «Restaurar» por fila; modal de confirmación con código/título.
- Texto sugerido: «¿Restaurar {codigo}? Si se recuperan sus archivos, volverá al panel como oculto.»
- Al confirmar, llamar `restaurarInmueble(id)`, mostrar toast de éxito e invalidar `['admin','inmuebles']` (ambas pestañas).
- En 409 o 404, mostrar el mensaje del backend y refrescar las dos pestañas según §9.1. No sustituir un conflicto de concurrencia por un aviso de archivos faltantes.
- Deshabilitar el botón sin conexión (`useEnLinea`) y mientras la mutación está en curso.
- Tras restaurar un `DELETED`, aparece en «Inmuebles» como `HIDDEN` y desaparece de «Papelera». En un reintento que devuelve 200, mostrar el estado del listado actualizado.

**Eliminar**

- Mantener el flujo de confirmación de `InmuebleForm.tsx`. Texto sugerido:

> El inmueble {codigo} dejará de aparecer en el sitio y pasará a la papelera. El plazo de retención es de 30 días. Después, el inmueble y sus archivos pueden eliminarse definitivamente.

- Tras un 200, invalidar `['admin','inmuebles']` para actualizar ambas pestañas. En 409 o 404, mostrar el mensaje del servidor y refrescar; no presentar la eliminación como exitosa.

**Accesibilidad**

- El botón de restaurar debe tener `aria-label` con el código del inmueble.
- El modal debe tener título y botón de cancelar; no cerrar solo con clic fuera si hay una mutación en curso.
- Los días restantes deben ser texto, no solo color.

### 9.5 Tests

| Archivo                          | Casos                                                                                                                                                                                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/admin-propiedades.test.ts`  | `listarInmueblesAdmin('deleted')` envía `status=deleted`; `restaurarInmueble` hace POST al BFF; propaga 409/404.                                                                                                                                                             |
| `AdminPropiedades.test.tsx`      | Pestañas y consulta diferida; días restantes con fecha futura, vencida, nula o ausente; restore e invalidación; 409 por bloqueo y por faltantes muestran sus respectivos mensajes; 404 refresca y elimina la fila obsoleta. Sin activar/ocultar en papelera; estado offline. |
| `InmuebleForm.test.tsx`          | El modal de eliminación contiene «papelera» y «30 días»; ante 409 o 404 muestra el mensaje del servidor y refresca sin notificar éxito.                                                                                                                                      |
| Ruta BFF (si hay patrón de test) | `POST` delega en backend con `idOrSlug`; propaga errores.                                                                                                                                                                                                                    |

Comandos:

```bash
npm run lint -w @jf/client
npm run typecheck -w @jf/client
npm test -w @jf/client -- \
  src/lib/admin-propiedades.test.ts \
  src/components/admin/AdminPropiedades.test.tsx \
  src/components/admin/InmuebleForm.test.tsx
```

### 9.6 Orden de trabajo

1. Añadir la ruta BFF `restore` y actualizar `docs/openapi.bff.yaml`; retirar `x-bff-exempt` de `docs/openapi.backend.yaml`; regenerar `gen:routes`/tipos BFF.
2. Extender `lib/admin-propiedades.ts` y sus tests.
3. Añadir pestañas, tabla de papelera y días restantes.
4. Añadir modal de restore e invalidación.
5. Cambiar el texto del modal de eliminación.
6. Ejecutar lint/typecheck/tests del cliente.
7. QA manual con emuladores + MinIO (ver §9.7).
8. Entregar el resultado de QA al responsable de D14. Solo después de verificar restore en staging y la Papelera desplegada en producción procede activar ambas políticas (§7).

### 9.7 QA manual

Con emuladores y MinIO levantados, y un admin sembrado:

1. Eliminar un inmueble con fotos y panoramas.
2. Abrir «Papelera»: aparece el inmueble, con días restantes y sin activar/ocultar.
3. Restaurar: confirmar; el inmueble vuelve a «Inmuebles» como oculto y desaparece de «Papelera».
4. Repetir restore sobre el inmueble oculto: 200, conserva `HIDDEN` y no toca R2. Activarlo desde «Inmuebles» y repetir restore por API: 200 y sigue `ACTIVE`.
5. Volver a eliminarlo, con una copia residual antigua en `softdeleted/`: verificar que el archivo corresponde al original actual y que `deletedAt` es nuevo. Repetir DELETE sobre ese `DELETED`: ni el objeto archivado ni las fechas deben renovarse.
6. En otro inmueble `DELETED` con fecha y dos claves, retirar una de ambos prefijos y conservar un original de la otra. Restore devuelve 409 por archivo faltante; tras refrescar, la fila sigue `DELETED` con la misma fecha. Repetir DELETE: ahora la fecha desaparece y se conserva el original disponible. Contrastar con un inmueble **sin claves referenciadas**: DELETE fija fecha y restore responde 200 sin llamar a R2.
7. Comprobar el texto del modal de eliminación antes de borrar.
8. Sin conexión: el botón restaurar se deshabilita.
9. **Restore competidor** (usar una pausa controlada como en T5): detener el DELETE después de limpiar los originales y antes de liberar el bloqueo. Lanzar restore: debe responder **409**, mostrar el mensaje de concurrencia y refrescar. Comprobar que fotos y panoramas siguen intactos en `softdeleted/` y ausentes de `derivados/`. Dejar terminar el DELETE: el inmueble sigue `DELETED` y los originales no reaparecen. Solo entonces lanzar otro restore: **200**, `HIDDEN` sin retención y originales presentes en `derivados/`.
10. Con la papelera abierta, simular que el documento de una fila ya no existe. Al restaurar, el 404 debe refrescar el listado y retirar la fila obsoleta; no mostrar un error de archivos faltantes.

### 9.8 Criterios de aceptación

- **AC4.1.1:** «Papelera» con días restantes y acción restaurar; el listado normal sigue mostrando `ACTIVE`/`HIDDEN`.
- **AC4.1.7:** el modal avisa de la papelera, el plazo de retención de 30 días y el posterior borrado definitivo del inmueble y sus archivos, sin prometer una hora exacta.
- **AC1.7.11 (UI):** restaurar llama al endpoint, vuelve a `HIDDEN` y conserva fotos/panoramas.
- **Concurrencia:** la operación que encuentra el bloqueo recibe 409; la UI muestra el mensaje del servidor, refresca y no reintenta en bucle. El 409 del restore competidor no modifica el archivo.
- Sin cambios en el sitio público ni en código backend; solo se retira `x-bff-exempt` de `docs/openapi.backend.yaml` al crear la ruta BFF.
- Sin códigos de error nuevos en el cliente; usar el mensaje del backend para 409/404.

### 9.9 Fuera de alcance

- Purga manual, job programado, Cloud Scheduler o Cloud Function de purga.
- Restauración masiva, auditoría de acciones de papelera, papelera de servicios/about.
- Traducción de la UI del panel (sigue en español).
- Cambios en `packages/functions`, `firestore.indexes.json`, R2 o scripts de infraestructura.

### 9.10 Riesgos y preguntas abiertas

- **`expiresAt` ausente o nulo:** mostrar un guion. El backfill solo fecha archivos completos; si faltan derivados, el inmueble queda sin fecha y requiere revisión.
- **DELETE/restore concurrentes:** el 409 no implica que se hayan perdido fotos. Mostrar el mensaje del servidor y refrescar; no reintentar en bucle ni suponer que el bloqueo se libera al cabo de 10 minutos.
- **Reloj local desviado:** los días son orientativos; si el backend aún permite restaurar, no bloquear por el texto.
- **TTL impreciso:** el documento puede seguir existiendo tras `expiresAt`; el botón restaurar debe basarse en la respuesta real, no solo en la fecha.
- **R2 y retención:** el plazo visible es de 30 días. Los 31 días de R2 incluyen un día de margen; no garantizan la disponibilidad de archivos durante toda la vida del documento. No mostrar 31 en la UI.
- **`x-bff-exempt` stale:** si se crea la ruta BFF sin retirar el marcador, `gen:routes:check` falla; retirarlo en el mismo cambio.
- **Nombres finales del contrato:** si T10-T13 cambian `expiresAt` o el enum, alinear `InmuebleAdmin` y el OpenAPI BFF antes de mergear.
- **Mensaje 409:** usar el mensaje del backend si está disponible; no duplicar el texto en varios componentes.

## 10. Estado tras T14 (cierre documental)

**T14 — Cierre documental y tipos: completo (solo documentación y regeneración de tipos).**

- **Backend (hecho, T10–T13):** AC1.7.10 (soft delete idempotente con `deletedAt`, `expiresAt = deletedAt + 30 días` solo con archivo completo, TTL de Firestore + lifecycle de R2, `codigo` no se reasigna, purga típica en 24 h tras expirar) y AC1.7.11 (restauración backend: `DELETED` → `HIDDEN`, retira `deletedAt`/`expiresAt`, recupera derivados de `softdeleted/`).
- **Frontend (handoff §9): hecho en el PR #196.** AC4.1.1 (vista «Papelera» con días restantes y restaurar) y AC4.1.7 (aviso de 30 días en el modal de eliminación).
- **No se modificó `packages/client` ni `packages/functions/src`:** el código de backend ya estaba verificado; T14 solo consolida documentación y regenera `@jf/shared-types`.

**Marcador `x-bff-exempt` retirado (PR #196):** existe la ruta BFF `packages/client/src/app/api/properties/[idOrSlug]/restore/route.ts`, así que el `POST /api/v1/properties/{idOrSlug}/restore` ya no lleva el marcador; tipos y `gen:routes` regenerados.

**Gate `softdeleted/` (D14):** ni el TTL de `properties.expiresAt` ni la regla lifecycle `softdeleted/` de R2 se despliegan a producción antes de verificar restore en staging y desplegar la UI de Papelera. Antes de D14 solo aplica `pending/` (`npm run r2:lifecycle -- --skip-softdeleted`); después del gate, TTL de `properties.expiresAt` (verificar con `gcloud firestore fields ttls list`) y política R2 completa (`npm run r2:lifecycle`). El backfill de legados precede al gate.

**Gate D14 — cumplido (2026-12-18):** restore completo verificado en staging y UI de Papelera verificada en producción; backfill `--dry-run` en producción con `escaneados: 0`, `candidatos: 0`, `idsInvalidos: []` y `errores: 0` (sin `--apply`); TTL `ACTIVE` en `properties.expiresAt`, `rate_limits.expiresAt` y `consignment_email_notifications.expiresAt`; lifecycle R2 activo con `pending/` a 1 día y `softdeleted/` a 31 días, sin expiración sobre `derivados/`. Evidencia: `docs/evidencia-r2-lifecycle.png`.
