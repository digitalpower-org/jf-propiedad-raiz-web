import type { Metadata } from 'next';
import type { Locale } from '@/i18n/config';
import { getRoute, type RouteKey } from '@/i18n/routes';
import { robotsDePagina } from './indexacion';
import { SITE_NAME, getBaseUrl } from './property-seo';

const MAX_DESCRIPCION = 160;

export interface PageSeoInput {
  /** Ruta sin parámetros (índice de servicios, contacto…). */
  readonly routeKey: RouteKey;
  /** Parámetros de la ruta (p. ej. `slug` del detalle de un servicio). */
  readonly params?: Readonly<Record<string, string>>;
  readonly locale: Locale;
  /** Título de la página en el idioma de la visita; se le añade el nombre del sitio. */
  readonly title: string;
  /** Solo si existe un texto real; no se inventa una descripción. */
  readonly description?: string;
  readonly indexar: boolean;
}

/** Metadatos de una página estática: título, descripción opcional, canonical, hreflang y robots. */
export function buildPageMetadata(input: PageSeoInput): Metadata {
  const { routeKey, locale, title, description, indexar, params = {} } = input;
  const base = getBaseUrl();
  const alternateEs = `${base}${getRoute(routeKey, 'es', params)}`;
  const alternateEn = `${base}${getRoute(routeKey, 'en', params)}`;
  const canonical = locale === 'es' ? alternateEs : alternateEn;
  const descripcion = description?.slice(0, MAX_DESCRIPCION);
  const conDescripcion = descripcion ? { description: descripcion } : {};

  return {
    title: `${title} | ${SITE_NAME}`,
    ...conDescripcion,
    alternates: {
      canonical,
      languages: { 'es-CO': alternateEs, en: alternateEn, 'x-default': alternateEs },
    },
    openGraph: {
      title,
      ...conDescripcion,
      url: canonical,
      type: 'website',
      locale: locale === 'es' ? 'es-CO' : 'en_US',
      siteName: SITE_NAME,
    },
    robots: robotsDePagina(indexar),
  };
}
