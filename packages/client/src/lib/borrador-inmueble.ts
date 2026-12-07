/**
 * Borrador local del editor de inmuebles (AC7.5.5): lo no guardado se conserva en el navegador
 * para no perderlo si se corta la conexión, se cierra la pestaña o se recarga. Se descarta al
 * guardar con éxito. El almacenamiento puede fallar (navegación privada, cuota): nunca rompe el
 * editor.
 */
import type { FormInmueble } from './admin-inmueble-form';

const PREFIJO = 'jf:borrador-inmueble:';

export interface Borrador {
  readonly valores: FormInmueble;
  /** Cuándo se escribió, en ISO. */
  readonly guardadoEn: string;
  /** Versión del inmueble sobre la que se editó; vacía al crear. */
  readonly baseUpdatedAt: string;
}

/** Clave del borrador: una por inmueble y otra para el inmueble nuevo. */
export const claveBorrador = (id?: string) => `${PREFIJO}${id ?? 'nuevo'}`;

function almacen(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function guardarBorrador(
  clave: string,
  valores: FormInmueble,
  baseUpdatedAt: string,
  ahora = new Date(),
): void {
  const borrador: Borrador = { valores, guardadoEn: ahora.toISOString(), baseUpdatedAt };
  try {
    almacen()?.setItem(clave, JSON.stringify(borrador));
  } catch {
    // Sin espacio o sin permiso: el editor sigue funcionando sin borrador.
  }
}

/** Lee el borrador; si no existe o no tiene la forma esperada, devuelve null. */
export function leerBorrador(clave: string, referencia: FormInmueble): Borrador | null {
  try {
    const texto = almacen()?.getItem(clave);
    if (!texto) return null;
    const dato: unknown = JSON.parse(texto);
    if (!esBorrador(dato, referencia)) return null;
    return dato;
  } catch {
    return null;
  }
}

export function borrarBorrador(clave: string): void {
  try {
    almacen()?.removeItem(clave);
  } catch {
    // Nada que hacer.
  }
}

/** El formulario guardado debe tener las mismas claves que el actual (otra versión se ignora). */
function esBorrador(dato: unknown, referencia: FormInmueble): dato is Borrador {
  if (typeof dato !== 'object' || dato === null) return false;
  const { valores, guardadoEn, baseUpdatedAt } = dato as Record<string, unknown>;
  if (typeof guardadoEn !== 'string' || typeof baseUpdatedAt !== 'string') return false;
  if (typeof valores !== 'object' || valores === null) return false;
  return Object.keys(referencia).every((k) => k in valores);
}
