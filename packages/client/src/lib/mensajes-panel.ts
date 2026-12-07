/** Mensajes del panel para errores de red (US7.4, AC7.4.10; AC5.4.11: nunca texto técnico). */
import { ApiError } from './api-error';

export const esTiempoAgotado = (error: unknown): boolean =>
  error instanceof ApiError && error.code === 'TIMEOUT';

/** Carga fallida de una sección: el resto de la página sigue usable y se ofrece «Reintentar». */
export function mensajeCarga(error: unknown, habitual: string): string {
  return esTiempoAgotado(error)
    ? 'El servidor tardó más de 15 segundos en responder. Revise su conexión y pulse «Reintentar».'
    : habitual;
}

/** Guardado sin respuesta a tiempo: puede haberse guardado, así que primero se recarga. */
export const MENSAJE_GUARDADO_SIN_RESPUESTA =
  'El servidor tardó demasiado en responder y no sabemos si se guardó. Lo escrito sigue aquí: ' +
  'recargue la página para ver lo guardado antes de volver a intentarlo.';
