import { act } from '@testing-library/react';

/** Simula perder o recuperar la conexión del navegador (AC7.5.6). */
export function simularConexion(enLinea: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => enLinea });
  act(() => {
    window.dispatchEvent(new Event(enLinea ? 'online' : 'offline'));
  });
}
