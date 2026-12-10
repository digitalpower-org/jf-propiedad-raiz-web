/**
 * ¿El panel se usa desde un celular con datos móviles? (US7.5, aviso al subir más de 2 fotos.)
 *
 * La Network Information API solo existe en Chrome/Android: si dice wifi o cable, no se avisa; si
 * dice celular o ahorro de datos, sí. Donde no existe (Safari en iPhone) no se puede saber, así que
 * en una pantalla táctil se asume que pueden ser datos móviles y se pregunta. En el computador no.
 */
interface Conexion {
  readonly type?: string;
  readonly saveData?: boolean;
}

export interface Entorno {
  readonly conexion?: Conexion | undefined;
  readonly pantallaTactil: boolean;
}

export const MAX_SUBIDAS_CON_DATOS = 2;

export function entornoDelNavegador(): Entorno {
  const nav: Navigator & { connection?: Conexion } = navigator;
  const tactil =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return { conexion: nav.connection, pantallaTactil: tactil };
}

export function puedeSerDatosMoviles({ conexion, pantallaTactil }: Entorno): boolean {
  const tipo = conexion?.type;
  if (tipo === 'wifi' || tipo === 'ethernet') return false;
  if (tipo === 'cellular' || conexion?.saveData === true) return true;
  return pantallaTactil;
}
