import * as admin from 'firebase-admin';
import { getApps, type App } from 'firebase-admin/app';

import type { ServerConfig } from '../config/server-config';

/**
 * Inicializa Firebase Admin una sola vez por instancia.
 *
 * Fuera del emulador de Functions se elimina `FIREBASE_AUTH_EMULATOR_HOST`
 * para que `verifyIdToken` valide contra Firebase Auth de producción, tal
 * como exige el flujo de sesión. Dentro del emulador se conserva: el cliente
 * local inicia sesión contra el emulador de Auth y sus tokens solo los valida
 * ese mismo emulador.
 */
export function getAdminApp(
  config: Pick<ServerConfig, 'firebaseProjectId' | 'firebaseAuthEmulatorHost'>,
): App {
  if (!getApps().length) {
    if (config.firebaseAuthEmulatorHost && process.env.FUNCTIONS_EMULATOR !== 'true') {
      delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    }
    admin.initializeApp({ projectId: config.firebaseProjectId });
  }
  return admin.app();
}
