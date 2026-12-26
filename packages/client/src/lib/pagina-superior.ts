import { parsePath, type RouteKey } from '@/i18n/routes';

/** Página a la que lleva el chevron «Volver»; todas tienen nombre en el diccionario `nav`. */
export type PaginaSuperior = Extract<RouteKey, 'home' | 'sale' | 'rent' | 'projects' | 'services'>;

/**
 * Página superior de una ruta pública (AC2.1.10). `null` en la portada, en rutas desconocidas y en
 * la ficha: su listado depende de la operación del inmueble, así que la ficha pone su propio chevron.
 */
export function paginaSuperior(pathname: string): PaginaSuperior | null {
  const clave = parsePath(pathname)?.key;
  if (!clave || clave === 'home' || clave === 'property') return null;
  return clave === 'serviceDetail' ? 'services' : 'home';
}
