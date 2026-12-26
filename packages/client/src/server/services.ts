/**
 * Servicios públicos: el listado `/api/v1/services` devuelve tarjetas ligeras de los ACTIVE
 * (titulo, resumen, orden, portada; sin `cuerpo`), y el detalle `/api/v1/services/{slug}`
 * devuelve el servicio completo con `cuerpo` y `fotos` (404 si no existe, está HIDDEN o DELETED).
 */

import 'server-only';
import type { Foto, Translatable } from '@jf/shared-types';
import { backendUrl } from '@/server/backend-url';
import { cabecerasLecturaPublica } from '@/server/cabeceras-lectura';

export interface ServiceDetail {
  readonly slug: string;
  readonly orden: number;
  readonly titulo: Translatable;
  readonly resumen?: Translatable | undefined;
  readonly cuerpo?: Translatable | undefined;
  readonly fotos?: readonly Foto[] | undefined;
}

/** Tarjeta del listado: sin `cuerpo` ni galería, con los derivados de la foto principal. */
export interface ServiceCard extends Omit<ServiceDetail, 'fotos'> {
  readonly portada?: readonly DerivadoPortada[] | undefined;
}

interface DerivadoPortada {
  readonly clave: string;
  readonly ancho: number;
}

interface RawService {
  slug?: string | undefined;
  status?: string | undefined;
  orden?: number | undefined;
  titulo?: Translatable | undefined;
  resumen?: Translatable | undefined;
  cuerpo?: Translatable | undefined;
  fotos?: readonly Foto[] | undefined;
  portada?: readonly DerivadoPortada[] | undefined;
}

interface ShowableService extends RawService {
  slug: string;
  orden: number;
  titulo: Translatable;
}

interface ServicesBody {
  success?: boolean;
  data?: { items?: unknown };
}

function isShowable(item: RawService): item is ShowableService {
  return (
    typeof item.slug === 'string' &&
    item.slug.trim() !== '' &&
    typeof item.titulo === 'object' &&
    item.titulo !== null &&
    typeof item.orden === 'number' &&
    (item.status === undefined || item.status === 'ACTIVE')
  );
}

export async function fetchActiveServicesServer(): Promise<ServiceCard[]> {
  const res = await fetch(backendUrl('/api/v1/services'), {
    headers: await cabecerasLecturaPublica(),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`El backend respondió ${res.status} al pedir los servicios.`);
  }

  const body = (await res.json()) as ServicesBody;
  const items = body.data?.items;
  if (!body.success || !Array.isArray(items)) {
    throw new Error('Respuesta inesperada del backend al pedir los servicios.');
  }

  return (items as RawService[])
    .filter(isShowable)
    .sort((a, b) => a.orden - b.orden)
    .map(({ slug, orden, titulo, resumen, cuerpo, portada }) => ({
      slug,
      orden,
      titulo,
      resumen,
      cuerpo,
      portada,
    }));
}

/** Detalle completo de un servicio ACTIVE (AC5.1.2); `null` si no existe o no es público (AC5.1.3). */
export async function fetchServiceBySlugServer(slug: string): Promise<ServiceDetail | null> {
  const res = await fetch(backendUrl(`/api/v1/services/${encodeURIComponent(slug)}`), {
    headers: await cabecerasLecturaPublica(),
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`El backend respondió ${res.status} al pedir el servicio ${slug}.`);
  }

  const body = (await res.json()) as { success?: boolean; data?: RawService };
  const servicio = body.data;
  if (!body.success || !servicio || !isShowable(servicio)) return null;

  const { orden, titulo, resumen, cuerpo, fotos } = servicio;
  return { slug: servicio.slug, orden, titulo, resumen, cuerpo, fotos: fotos ?? [] };
}
