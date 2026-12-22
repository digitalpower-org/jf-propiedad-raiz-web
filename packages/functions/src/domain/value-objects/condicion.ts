import { ApiError } from '../errors/api-error';
import { errorCode } from '../errors/errorCatalog';
import type { Operacion } from './operacion';

/**
 * Condición de la obra (decidido 2026-12-21). Coincide con `shared-types/src/models/common.d.ts`
 * (`Condicion`). Es un filtro de frontend del catálogo (AC2.2.1): no tiene índice propio.
 */
export const CONDICIONES = ['OBRA_NEGRA', 'OBRA_GRIS', 'A_ESTRENAR', 'USADO'] as const;

export type Condicion = (typeof CONDICIONES)[number];

/** Nadie alquila una obra negra o gris: con `ALQUILER` solo caben estas dos. */
const CONDICIONES_DE_ALQUILER: readonly Condicion[] = ['A_ESTRENAR', 'USADO'];

/**
 * Con `ALQUILER` solo se admite `A_ESTRENAR` o `USADO`. Con `VENTA` cabe cualquiera y con
 * `PROYECTO_SOBRE_PLANOS` la condición no se usa (no se rechaza para que cambiar la operación de
 * un inmueble no obligue a borrarla). Sin condición siempre es válido.
 */
export function asegurarCondicionCompatible(datos: {
  readonly operacion: Operacion;
  readonly condicion?: Condicion | undefined;
}): undefined {
  if (datos.condicion === undefined || datos.operacion !== 'ALQUILER') return;
  if (CONDICIONES_DE_ALQUILER.includes(datos.condicion)) return;
  throw new ApiError(errorCode.validationError, 'Condición no válida para un alquiler', [
    { field: 'condicion', issue: 'Un alquiler solo puede ser A_ESTRENAR o USADO' },
  ]);
}
