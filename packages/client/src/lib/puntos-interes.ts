/**
 * Catálogo de categorías de puntos de interés (AC2.4.4) con su nombre en los dos idiomas. Los
 * códigos se guardan sin traducir (AC0.4.6); el nombre se pone en pantalla. Fuente única para la
 * ficha pública y el editor del panel.
 */
import type { PuntoInteresCategoria } from '@jf/shared-types';

export interface CategoriaPuntoInteres {
  readonly value: PuntoInteresCategoria;
  readonly es: string;
  readonly en: string;
}

export const CATEGORIAS_PUNTO_INTERES: readonly CategoriaPuntoInteres[] = [
  { value: 'EDUCACION', es: 'Educación', en: 'Education' },
  { value: 'SALUD', es: 'Salud', en: 'Healthcare' },
  { value: 'TRANSPORTE_PUBLICO', es: 'Transporte público', en: 'Public transport' },
  { value: 'AVENIDA_PRINCIPAL', es: 'Vía principal', en: 'Main road' },
  { value: 'AEROPUERTO', es: 'Aeropuerto', en: 'Airport' },
  { value: 'ZONA_COMERCIAL', es: 'Comercio', en: 'Shopping' },
  { value: 'GASTRONOMIA', es: 'Gastronomía', en: 'Dining' },
  { value: 'NATURALEZA', es: 'Naturaleza', en: 'Nature' },
  { value: 'TURISMO', es: 'Turismo', en: 'Sightseeing' },
  { value: 'DEPORTE_RECREACION', es: 'Deporte y recreación', en: 'Sports and recreation' },
];

/** Categoría del catálogo por su código; `undefined` si no es una categoría conocida. */
export function categoriaPuntoInteres(valor?: string): CategoriaPuntoInteres | undefined {
  return CATEGORIAS_PUNTO_INTERES.find((c) => c.value === valor);
}
