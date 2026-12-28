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

/** Guardado rechazado de un documento único (`que`: «Nosotros», «las empresas aliadas»…). */
export function mensajeGuardado(error: unknown, que: string): string {
  if (esTiempoAgotado(error)) return MENSAJE_GUARDADO_SIN_RESPUESTA;
  if (error instanceof ApiError && error.status === 409)
    return (
      `Otra persona guardó cambios en ${que} mientras usted editaba. Lo que escribió sigue aquí: ` +
      'copie lo que necesite, recargue la página y vuelva a aplicarlo.'
    );
  if (error instanceof ApiError && error.status === 422)
    return 'El servidor rechazó algunos datos. Revise los campos e intente de nuevo.';
  return 'No se pudo guardar. Revise su conexión e intente de nuevo.';
}

/**
 * Papelera (AC1.7.10, AC1.7.11): explica en lenguaje claro un 404 o 409 al eliminar o restaurar.
 * Los mensajes del backend son técnicos («Lease vencido», «Token inválido»), así que no se
 * muestran tal cual (AC5.4.11). Un 409 solo se presenta como archivos faltantes si el backend
 * lo dijo; cualquier otro es una operación en curso.
 */
export function mensajePapelera(
  error: unknown,
  codigo: string,
  accion: 'eliminar' | 'restaurar',
): string {
  if (esTiempoAgotado(error)) {
    return `El servidor tardó demasiado en responder. Revise la lista: puede que ${codigo} ya se haya ${accion === 'eliminar' ? 'eliminado' : 'restaurado'}.`;
  }
  if (error instanceof ApiError && error.status === 404) {
    return `${codigo} ya no existe: pudo haberse borrado definitivamente. La lista se actualizó.`;
  }
  if (error instanceof ApiError && error.status === 409) {
    if (/derivado archivado/i.test(error.message)) {
      return `No se pudo restaurar ${codigo}: faltan algunas de sus fotos archivadas. Avise al equipo técnico.`;
    }
    return `${codigo} tiene otra operación en curso. Espere unos minutos y vuelva a intentarlo.`;
  }
  return `No se pudo ${accion} ${codigo}. Intente de nuevo.`;
}
