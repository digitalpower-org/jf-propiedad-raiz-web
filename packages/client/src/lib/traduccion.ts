/**
 * Estado de la traducción al inglés de un campo traducible (US0.5), compartido por los editores
 * del panel.
 */
import type { Translatable } from '@jf/shared-types';

/** «Actualizada» o «Pendiente» (AC0.5.11). */
export type EstadoTraduccion = 'Actualizada' | 'Pendiente';

/** «Actualizada» con `en` relleno y `enPendiente` falso; «Pendiente» en el resto (AC0.5.11). */
export function estadoTraduccion(campo: Translatable | undefined): EstadoTraduccion {
  return campo?.en?.trim() && campo.enPendiente !== true ? 'Actualizada' : 'Pendiente';
}
