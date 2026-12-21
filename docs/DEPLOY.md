# Despliegue a producción

Guía del primer despliegue de jfpropiedadraiz.com (MT0.3, MT6.1). Primero se publica en la URL
genérica `…hosted.app` con `NEXT_PUBLIC_NOINDEX=1`. Cuando todo funciona se pasa al dominio.

Piezas:

| Pieza                         | Dónde                                     | Configuración                                      |
| :---------------------------- | :---------------------------------------- | :------------------------------------------------- |
| Sitio Next.js (páginas + BFF) | Firebase App Hosting, backend `jf-web`    | `packages/client/apphosting.yaml` + consola        |
| Backend (función `api`)       | Cloud Functions 2.ª gen.                  | `packages/functions` + Secret Manager              |
| Base de datos                 | Firestore `(default)`                     | `firestore.rules`, `firestore.indexes.json`        |
| Login del panel               | Firebase Authentication (Google)          | consola                                            |
| Fotos                         | Cloudflare R2, bucket `jf-media`          | `infra/r2`, `scripts/r2-init.sh`                   |
| Correos del sitio             | Resend                                    | dominio verificado + webhook                       |
| DNS                           | Cloudflare (hoy `ns1/ns2.whdns.co`)       | manual fuera del repo                              |

Proyecto: `jf-propiedad-raiz`. Dueños (IAM Owner): la cuenta del negocio y la del desarrollador.
La cuenta de facturación (Blaze) es de la empresa, tipo Organización.

## 1. Decisiones antes de crear recursos

Estas cosas no se pueden cambiar después, o cambiarlas cuesta mucho.

1. **Región: `us-east4` (decidida).** La base `(default)` de Firestore ya existe en `us-east4` y
   esa ubicación es permanente. Functions ya corre en `us-east4` (`REGION` en
   `packages/functions/src/index.ts`) y App Hosting se crea en `us-east4`.
   `FUNCTIONS_BASE_URL` de `packages/client/apphosting.yaml` ya apunta a `us-east4`. Así ninguna
   lectura cruza regiones.
2. **ID del proyecto: `jf-propiedad-raiz`** (número 1055735013017). Coincide con el repo.

## 2. Backend listo para desplegar (hecho el 2026-12-09)

1. **Variables por entorno.**
   - Local: `packages/functions/.env.local`, que solo lee el emulador. **No usar `.env`**:
     `firebase deploy` lo sube y producción usaría el traductor falso y MinIO.
   - Producción, valores no secretos: copiar `packages/functions/.env.prod.example` a `.env.prod`
     (gitignored) y llenarlo. Se carga porque `.firebaserc` define el alias `prod`; desplegar
     siempre con `--project prod`.
   - Secretos, en Secret Manager y declarados en `packages/functions/src/index.ts` (`SECRETOS`):
     `BFF_INTERNAL_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `R2_ACCESS_KEY_ID` y
     `R2_SECRET_ACCESS_KEY`. Ninguno puede estar también en `.env.prod`: el despliegue falla. En
     el emulador no se declaran (si no, el emulador leería los de producción con su gcloud).
2. **Validación perezosa.** `index.ts` solo declara la función; la app (y la validación de
   `server-config.ts`) se arma en la primera petición desde `construir-app.ts`. El análisis del
   despliegue carga el módulo sin secretos y no falla. Si falta configuración, la petición
   responde 500 y el error queda en los logs (`api_arranque_fallido`).
3. **Traductor real.** API habilitada y `roles/cloudtranslate.user` concedido. `TRANSLATOR_FAKE`
   ya no llega a producción (solo está en `.env.local`).
4. **Región y recursos.** `us-east4`, 1 GiB, 1 vCPU, 120 s y hasta 10 instancias (sharp procesa
   fotos de hasta 50 MP y panorámicas). URL: `https://us-east4-jf-propiedad-raiz.cloudfunctions.net/api`.
5. **Cuenta de servicio propia (opcional).** Functions 2.ª gen. usa por defecto
   `1055735013017-compute@developer.gserviceaccount.com`, con `roles/editor` sobre todo el
   proyecto. Para restringirla: crear `jf-functions` con `roles/datastore.user`,
   `roles/cloudtranslate.user`, `roles/secretmanager.secretAccessor` y `roles/logging.logWriter`,
   y poner `FUNCTIONS_SERVICE_ACCOUNT=jf-functions@jf-propiedad-raiz.iam.gserviceaccount.com` en
   `.env.prod`.

Desplegar (después de crear los secretos de §3):

```bash
firebase deploy --only functions --project prod
```

## 3. Pasos en la consola (en orden)

1. **Blaze** activo con la cuenta de facturación de la empresa. Alerta de presupuesto de
   COP 40.000/mes (≈ USD 10), registrada el 2026-12-09 en `docs/TODOS.md` (MT0.3); confirmar
   umbrales y destinatarios en Facturación → Presupuestos y alertas. La alerta avisa, no corta el
   gasto: para el traductor, el tope duro es la cuota diaria de Cloud Translation.
2. **APIs** (hecho, 2026-12-08): Secret Manager, Cloud Translation, Cloud Build, Cloud Run,
   Artifact Registry, App Hosting y Eventarc.
3. **Firestore** (ya existe): `(default)` en `us-east4`.
4. **Authentication**:
   - Habilitar el proveedor Google con correo de soporte `jfpropiedadraiz@gmail.com`.
   - En _Authorized domains_, agregar el dominio `…hosted.app` cuando exista y, al final,
     `jfpropiedadraiz.com` y `www.jfpropiedadraiz.com`.
5. **App web** (hecho, 2026-12-10): el `apiKey` de la app web ya está en
   `NEXT_PUBLIC_FIREBASE_API_KEY` de `packages/client/apphosting.yaml`. No es secreto.
6. **Secretos** (Secret Manager). El nombre del secreto es el mismo de la variable, así
   `defineSecret('BFF_INTERNAL_KEY')` lo encuentra sin más. Nunca pegar valores en chats ni en el
   repo.
   - Hechos (2026-12-08, generados al azar, 64 caracteres, nadie los ha visto):
     `BFF_INTERNAL_KEY` (App Hosting y Functions) y `SESSION_JWT_SECRET` (solo App Hosting).
   - Hechos después (2026-12-10 a 2026-12-14), con el valor que dio cada servicio. Para crearlos de
     nuevo en otro proyecto:
     ```bash
     gcloud secrets create RESEND_API_KEY --project jf-propiedad-raiz --data-file=-
     gcloud secrets create RESEND_WEBHOOK_SECRET --project jf-propiedad-raiz --data-file=-
     gcloud secrets create R2_ACCESS_KEY_ID --project jf-propiedad-raiz --data-file=-
     gcloud secrets create R2_SECRET_ACCESS_KEY --project jf-propiedad-raiz --data-file=-
     ```
     Cada comando espera el valor por la entrada estándar: pegarlo y terminar con Ctrl+D dos veces (sin
     Enter antes, para no guardar un salto de línea). `firebase deploy` da acceso a la cuenta de
     servicio de Functions a los secretos que la función declare.
   - Rotar una llave: `gcloud secrets versions add <NOMBRE> --data-file=-` y volver a desplegar.
7. **Backend de Functions** (desplegado el 2026-12-10, con los 6 secretos ya creados): resolver §2 y luego
   `firebase deploy --project prod --only functions,firestore:rules,firestore:indexes`.
8. **Usuarios del panel**: crear en Firestore `authorized_users/<correo en minúsculas>` para Juan y
   para quien administre. `npm run seed:admins` apunta al emulador y no sirve para producción.
9. **App Hosting**:
   - Crear el backend `jf-web` conectado a GitHub, con directorio raíz **`packages/client`**, rama
     en vivo `main` y región `us-east4`. Después dar acceso a los secretos:
     `firebase apphosting:secrets:grantaccess BFF_INTERNAL_KEY,SESSION_JWT_SECRET --backend jf-web`.
   - En Configuración → Entorno, agregar los secretos `BFF_INTERNAL_KEY → BFF_INTERNAL_KEY` y
     `SESSION_JWT_SECRET → SESSION_JWT_SECRET`, disponibles en compilación y ejecución. No van en
     `apphosting.yaml`: el emulador lo lee e intentaría traerlos del proyecto real.
   - El resto de variables sale de `packages/client/apphosting.yaml`.
10. **R2**:
    - Token _Object Read & Write_ solo sobre `jf-media`.
    - Regla de lifecycle `pending/` a 1 día.
    - Regla de lifecycle `softdeleted/` a 31 días (30 días de retención + 1 de margen): **no**
      aplicarla en producción antes del gate D14. Antes de D14 aplicar solo `pending/` con
      `npm run r2:lifecycle -- --skip-softdeleted`; después del gate, `npm run r2:lifecycle`
      (política completa: `pending/` y `softdeleted/`).
    - Agregar a CORS el dominio `…hosted.app` con `PUT` (subidas del panel) y `GET`/`HEAD` (el
      visor 360° dibuja la panorámica con WebGL y sin CORS no carga). Base: `infra/r2/cors.xml`.
    - Mientras `media.` no exista: activar `r2.dev` y usar esa URL en `R2_PUBLIC_BASE_URL` y en
      `NEXT_PUBLIC_MEDIA_BASE_URL`.
11. **Resend**:
    - Verificar `jfpropiedadraiz.com` con los registros DNS que da Resend.
    - Webhook de entrega hacia
      `https://us-east4-jf-propiedad-raiz.cloudfunctions.net/api/api/v1/webhooks/resend-delivery`.
      La primera `api` es el nombre de la función; confirmar la URL exacta con
      `firebase functions:list`. Su secreto va en `RESEND_WEBHOOK_SECRET`.

## 4. Backfill de legados con archivado

Para migrar inmuebles `DELETED` existentes sin `expiresAt` (legados del soft delete anterior):

1. **Dry-run primero** (sin cambios):
   ```bash
   npm run backfill:property-expiry -- --project jf-propiedad-raiz --dry-run
   ```
   Muestra cuántos inmuebles son candidatos, cuántos ya tienen vencimiento y cuántos IDs no son válidos.

2. **Aplicar** (requiere credenciales R2):
   ```bash
   R2_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com" \
   R2_BUCKET="jf-media" \
   R2_ACCESS_KEY_ID="..." \
   R2_SECRET_ACCESS_KEY="..." \
   npm run backfill:property-expiry -- --project jf-propiedad-raiz --apply
   ```

El script:
- Escanea solo `DELETED` sin `expiresAt`.
- Adquiere un lock por inmueble (10 minutos).
- Para cada candidato con medios:
  - Copia los derivados de `derivados/` a `softdeleted/` (modo `eliminada-sin-vencimiento`).
  - Si falta algún derivado o solo existe en `softdeleted/` sin fuente verificable, **no** programa vencimiento y libera el lock.
  - Si todos los derivados se archivaron (o el inmueble no tiene medios), normaliza `deletedAt` y fija `expiresAt = deletedAt + 30 días`.
  - Tras confirmar el vencimiento, elimina los originales de `derivados/` (mejor esfuerzo).
- Reporta: `actualizados`, `faltantes`, `yaVigentes`, `cambiados` (restaurados durante el proceso), `ocupados` (locks) y `errores`.

**Conciliación manual de locks `media` (§4.1):** un lock en fase `media` vencido no se retira automáticamente ni por antigüedad. Antes de reintentar un backfill o un DELETE sobre ese inmueble, el operador confirma que la invocación anterior terminó, resuelve cada petición R2 de resultado incierto (ninguna puede seguir modificando objetos), inspecciona el documento y ambos prefijos (`derivados/` y `softdeleted/`) para todas las claves, distingue archivos válidos, parciales, antiguos o ausentes, y solo entonces retira el bloqueo en una transacción que verifica el mismo token y fase observados. Si no se puede completar alguna comprobación, se conserva el bloqueo y se reporta. El reintento empieza con un token nuevo.

**Gate D14:** ejecutar el backfill **antes** de habilitar el TTL de `properties.expiresAt` y la regla lifecycle `softdeleted/` en R2. Así los legados migrados dentro de la ventana de 30 días serán restaurables.

**Despliegue del TTL y la política R2 completa (solo después del gate D14):**

1. Desplegar el TTL de `properties.expiresAt`:
   ```bash
   firebase deploy --only firestore:indexes --project prod
   ```
2. Verificar que el TTL está activo:
   ```bash
   gcloud firestore fields ttls list --project jf-propiedad-raiz
   ```
   Debe aparecer `properties.expiresAt` con estado `ACTIVE` (idem `rate_limits.expiresAt` y `consignment_email_notifications.expiresAt` si se corrigieron).
3. Aplicar la política R2 completa al bucket de producción:
   ```bash
   R2_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com" \
   R2_BUCKET="jf-media" \
   R2_ACCESS_KEY_ID="..." \
   R2_SECRET_ACCESS_KEY="..." \
   npm run r2:lifecycle
   ```
   Leer la política resultante y confirmar: `pending/` a 1 día, `softdeleted/` a 31 días y ninguna expiración sobre `derivados/`.

   El script **reemplaza todas** las reglas del bucket por las de `infra/r2/lifecycle.json` (que no incluye la «Default Multipart Abort Rule» de Cloudflare) y necesita un token R2 con permiso «Admin Read & Write»: el de Functions es de objetos y responde `Access Denied`. Alternativa usada en producción el 2026-12-17: crear cada regla desde el panel (R2 → `jf-media` → Settings → Object lifecycle rules), sin tocar las demás.

No desplegar en producción un `firestore.indexes.json` que habilite `properties.expiresAt` ni aplicar la política completa del bucket antes de D14; el backend de functions sí puede desplegarse antes.

**Estado del gate D14 (2026-12-18): cumplido.** Restore completo verificado en staging y UI de Papelera verificada en producción; el backfill en producción (`npm run backfill:property-expiry -- --project jf-propiedad-raiz --dry-run`) devolvió `escaneados: 0`, `candidatos: 0`, `idsInvalidos: []` y `errores: 0` (no requirió `--apply`); el TTL está `ACTIVE` en `properties.expiresAt`, `rate_limits.expiresAt` y `consignment_email_notifications.expiresAt`; y las reglas lifecycle de R2 están activas: `pending/` a 1 día y `softdeleted/` a 31 días, sin expiración sobre `derivados/` (evidencia: `docs/evidencia-r2-lifecycle.png`). Las reglas se crearon desde el panel de Cloudflare; el token de Functions no tiene permiso de lifecycle.

## 5. Monorepo en App Hosting (resuelto el 2026-12-10)

El cliente depende del workspace `@jf/shared-types` y el único `package-lock.json` está en la raíz.
El buildpack de App Hosting solo reconoce un monorepo si en la raíz hay `turbo.json` o `nx.json`;
sin ellos compila `packages/client` aislado y falla con «Missing dependency lock file at path
'/workspace/packages/client'» (primer _rollout_ de `jf-web`).

Por eso la raíz tiene un `turbo.json` mínimo y `turbo` como devDependency. Con el directorio raíz
del backend en `packages/client`, el buildpack instala con el lockfile de la raíz y compila con
`turbo run build --filter=@jf/client --env-mode=loose`, sin perder el adaptador de Next. `turbo` no
se usa en el desarrollo local ni en CI. Si se quitara `turbo` de las devDependencies, el buildpack
volvería a compilar todo el monorepo con `npm run build` de la raíz.

## 6. Verificación del primer despliegue (en `hosted.app`)

Estado 2026-12-20: las cinco primeras casillas se cumplieron en `hosted.app` (sitio en uso, Papelera
probada en producción el 2026-12-18). La consignación de prueba sigue abierta hasta definir
`CONSIGNMENT_TO_EMAIL`.

- [x] `/robots.txt` responde `Disallow: /` y las páginas llevan `noindex`.
- [x] Inicio, venta, alquiler, proyectos, una ficha, servicios y Nosotros cargan con datos y fotos.
- [x] `/es/pagina-inexistente` muestra la 404 del sitio.
- [x] Login de Google en `/es/admin` con un correo de `authorized_users`. Un correo no autorizado
      queda fuera.
- [x] Crear un inmueble de prueba con fotos, ocultarlo y borrarlo.
- [ ] Consignación de prueba: el correo llega a `CONSIGNMENT_TO_EMAIL` y el webhook marca la entrega.
- [ ] Logs de App Hosting y Functions sin errores de configuración.

## 7. Paso al dominio

1. DNS a Cloudflare con el manual externo. Correo: nube gris, y el MX sigue en cPanel.
2. Conectar `jfpropiedadraiz.com` y `www` al backend de App Hosting (Configuración → Dominios).
3. Conectar `media.jfpropiedadraiz.com` al bucket y desactivar `r2.dev`.
4. Quitar `NEXT_PUBLIC_NOINDEX` de `apphosting.yaml`, poner `NEXT_PUBLIC_SITE_URL` en
   `https://jfpropiedadraiz.com` (hoy apunta a `hosted.app`), `NEXT_PUBLIC_MEDIA_BASE_URL` y
   `R2_PUBLIC_BASE_URL` en `https://media.jfpropiedadraiz.com` y volver a desplegar. Las
   `NEXT_PUBLIC_` se fijan al compilar.
5. CORS de R2 y _Authorized domains_ con el dominio definitivo.
6. Enviar el sitemap en Google Search Console.
