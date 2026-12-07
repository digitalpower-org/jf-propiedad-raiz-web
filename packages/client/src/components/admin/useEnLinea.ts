'use client';

import { useSyncExternalStore } from 'react';

function suscribir(avisar: () => void) {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  return () => {
    window.removeEventListener('online', avisar);
    window.removeEventListener('offline', avisar);
  };
}

/**
 * ¿Hay conexión? (AC7.5.6). Sin conexión el panel deshabilita guardar, subir y las demás acciones
 * de red; lo escrito se queda en el formulario. En el servidor se asume que sí.
 */
export function useEnLinea(): boolean {
  return useSyncExternalStore(
    suscribir,
    () => navigator.onLine,
    () => true,
  );
}
