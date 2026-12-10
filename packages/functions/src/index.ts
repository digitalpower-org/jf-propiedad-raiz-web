import type { Express } from 'express';
import { setGlobalOptions } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';

/** Región de Functions: la misma de Firestore (`(default)` está en us-east4) y de App Hosting. */
export const REGION = 'us-east4';

setGlobalOptions({
  region: REGION,
  maxInstances: 10,
  // El procesamiento de imágenes con sharp (fotos de hasta 50 MP y panorámicas) no cabe en los
  // 256 MiB por defecto ni siempre en 60 s.
  memory: '1GiB',
  cpu: 1,
  timeoutSeconds: 120,
  // Cuenta de servicio propia (opcional, docs/DEPLOY.md §2): si no se define, Functions usa la
  // cuenta de cómputo por defecto.
  ...(process.env.FUNCTIONS_SERVICE_ACCOUNT
    ? { serviceAccount: process.env.FUNCTIONS_SERVICE_ACCOUNT }
    : {}),
});

/**
 * Secretos de Secret Manager que la función recibe como variables de entorno en producción.
 * Ninguno puede estar también en un `.env` desplegado (`.env` o `.env.prod`): el despliegue falla.
 */
export const SECRETOS = [
  'BFF_INTERNAL_KEY',
  'RESEND_API_KEY',
  'RESEND_WEBHOOK_SECRET',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
] as const;

/**
 * En el emulador no se declaran: si se declararan, el emulador buscaría sus valores en Secret
 * Manager con las credenciales de gcloud de quien lo corre y usaría los de producción. En local
 * salen de `packages/functions/.env.local`.
 */
const enEmulador = process.env.FUNCTIONS_EMULATOR === 'true';

let app: Promise<Express> | undefined;

/** La app se arma en la primera petición (validación perezosa de la configuración). */
function obtenerApp(): Promise<Express> {
  app ??= import('./construir-app.js')
    .then(({ construirApp }) => construirApp())
    .catch((error: unknown) => {
      // Si la configuración falla, la siguiente petición vuelve a intentarlo.
      app = undefined;
      throw error;
    });
  return app;
}

export const api = onRequest(
  { secrets: enEmulador ? [] : SECRETOS.map((nombre) => defineSecret(nombre)) },
  async (req, res) => {
    let express: Express;
    try {
      express = await obtenerApp();
    } catch (error) {
      // Configuración inválida o faltante: se registra y se responde, sin dejar la petición colgada.
      console.error('api_arranque_fallido', error instanceof Error ? error.message : error);
      res.status(500).json({ success: false, data: { code: 'INTERNAL' } });
      return;
    }
    express(req, res);
  },
);
