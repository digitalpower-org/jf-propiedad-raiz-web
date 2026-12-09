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
   esa ubicación es permanente. Functions (`setGlobalOptions` en `packages/functions/src/index.ts`)
   debe pasar de `us-central1` a `us-east4`, y App Hosting se crea en `us-east4`.
   `FUNCTIONS_BASE_URL` de `packages/client/apphosting.yaml` ya apunta a `us-east4`. Así ninguna
   lectura cruza regiones.
2. **ID del proyecto: `jf-propiedad-raiz`** (número 1055735013017). Coincide con el repo.

## 2. Bloqueantes del backend (antes del primer `firebase deploy --only functions`)

1. **El `.env` de Functions se sube con el despliegue.** `firebase deploy` carga
   `packages/functions/.env` y `.env.<projectId o alias>`. Solo `.env.local` queda fuera, porque es exclusivo
   del emulador. Hoy `.env` tiene los valores de desarrollo: MinIO, `TRANSLATOR_FAKE=1` y la llave
   local. Si se despliega así, producción usa el traductor falso y el R2 local. Propuesta:
   - Valores locales → `packages/functions/.env.local` (lo lee solo el emulador).
   - Valores de producción no secretos → `packages/functions/.env.prod`, que se carga porque
     `.firebaserc` define el alias `prod`. Se despliega siempre con `--project prod`:
     `R2_ENDPOINT`, `R2_REGION`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL`, `RESEND_FROM_EMAIL`,
     `CONSIGNMENT_TO_EMAIL`, `BFF_URL`.
   - Secretos → Secret Manager, declarados en la función (`onRequest({ secrets: [...] })` o
     `defineSecret`): `BFF_INTERNAL_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`,
     `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. Una misma variable no puede estar a la vez en un
     `.env` y como secreto: el despliegue falla.
2. **Validación al cargar el módulo.** `server-config.ts` valida `process.env` apenas se importa.
   Durante el análisis del despliegue, el CLI carga el código sin los secretos. Hay que comprobar
   que la validación no tumbe ese análisis; si lo hace, validar de forma perezosa.
3. **Traductor real.** Hecho en el proyecto: la Translation API está habilitada, la cuenta de
   servicio de Functions tiene `roles/cloudtranslate.user` y una traducción de prueba con la API v2
   respondió bien. Falta solo que `TRANSLATOR_FAKE` no llegue a producción (punto 1).
4. **Cuenta de servicio de Functions.** Functions 2.ª gen. corre con la cuenta por defecto
   `1055735013017-compute@developer.gserviceaccount.com`, que tiene `roles/editor` sobre todo el
   proyecto. Conviene una cuenta propia (`serviceAccount` en `setGlobalOptions`) con solo:
   `roles/datastore.user`, `roles/cloudtranslate.user`, `roles/secretmanager.secretAccessor` y
   `roles/logging.logWriter`.

## 3. Pasos en la consola (en orden)

1. **Blaze** activo con la cuenta de facturación de la empresa. Presupuesto de USD 10/mes con
   alertas al 50, 90 y 100 % a los dos correos.
2. **APIs** (hecho, 2026-12-08): Secret Manager, Cloud Translation, Cloud Build, Cloud Run,
   Artifact Registry, App Hosting y Eventarc.
3. **Firestore** (ya existe): `(default)` en `us-east4`.
4. **Authentication**:
   - Habilitar el proveedor Google con correo de soporte `jfpropiedadraiz@gmail.com`.
   - En _Authorized domains_, agregar el dominio `…hosted.app` cuando exista y, al final,
     `jfpropiedadraiz.com` y `www.jfpropiedadraiz.com`.
5. **App web**: Configuración del proyecto → Tus apps → Web. Copiar el `apiKey` a
   `NEXT_PUBLIC_FIREBASE_API_KEY` en `packages/client/apphosting.yaml`. No es secreto.
6. **Secretos** (Secret Manager). El nombre del secreto es el mismo de la variable, así
   `defineSecret('BFF_INTERNAL_KEY')` lo encuentra sin más. Nunca pegar valores en chats ni en el
   repo.
   - Hechos (2026-12-08, generados al azar, 64 caracteres, nadie los ha visto):
     `BFF_INTERNAL_KEY` (App Hosting y Functions) y `SESSION_JWT_SECRET` (solo App Hosting).
   - Pendientes, con el valor que dé cada servicio:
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
7. **Backend de Functions**: resolver §2 y luego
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

## 4. Riesgo conocido: monorepo

El cliente depende del workspace `@jf/shared-types` y el único `package-lock.json` está en la
raíz. La documentación de App Hosting solo cubre monorepos con Turborepo y Nx, y no aclara si la
instalación usa el lockfile de la raíz cuando el directorio raíz es `packages/client`. Hay que
verificarlo en el primer _rollout_. Si la instalación falla con `@jf/shared-types` no encontrado,
las salidas son:

- Directorio raíz `/` con `scripts.buildCommand` / `runCommand` propios en `apphosting.yaml`.
  Ojo: eso desactiva el adaptador de Next.
- Que `shared-types` deje de ser una dependencia de instalación del cliente, si solo aporta tipos.

## 5. Verificación del primer despliegue (en `hosted.app`)

- [ ] `/robots.txt` responde `Disallow: /` y las páginas llevan `noindex`.
- [ ] Inicio, venta, alquiler, proyectos, una ficha, servicios y Nosotros cargan con datos y fotos.
- [ ] `/es/pagina-inexistente` muestra la 404 del sitio.
- [ ] Login de Google en `/es/admin` con un correo de `authorized_users`. Un correo no autorizado
      queda fuera.
- [ ] Crear un inmueble de prueba con fotos, ocultarlo y borrarlo.
- [ ] Consignación de prueba: el correo llega a `CONSIGNMENT_TO_EMAIL` y el webhook marca la entrega.
- [ ] Logs de App Hosting y Functions sin errores de configuración.

## 6. Paso al dominio

1. DNS a Cloudflare con el manual externo. Correo: nube gris, y el MX sigue en cPanel.
2. Conectar `jfpropiedadraiz.com` y `www` al backend de App Hosting (Configuración → Dominios).
3. Conectar `media.jfpropiedadraiz.com` al bucket y desactivar `r2.dev`.
4. Quitar `NEXT_PUBLIC_NOINDEX` de `apphosting.yaml`, poner `NEXT_PUBLIC_MEDIA_BASE_URL` y
   `R2_PUBLIC_BASE_URL` en `https://media.jfpropiedadraiz.com` y volver a desplegar. Las
   `NEXT_PUBLIC_` se fijan al compilar.
5. CORS de R2 y _Authorized domains_ con el dominio definitivo.
6. Enviar el sitemap en Google Search Console.
