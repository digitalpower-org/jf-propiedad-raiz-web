/**
 * Helper puro para derivar el slug de un servicio a partir del título en español.
 * Compartido por `crear-services` y `actualizar-services` para validar unicidad.
 * El slug resultante cumple el patrón `^[a-z0-9]+(?:-[a-z0-9]+)*$`.
 */

import { slugify } from '../../../domain/value-objects/slug';

export function slugDesdeTitulo(tituloEs: string): string {
  return slugify(tituloEs);
}
