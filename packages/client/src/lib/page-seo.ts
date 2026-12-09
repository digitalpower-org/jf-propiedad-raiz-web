import type { Metadata } from 'next';
import type { Locale } from '@/i18n/config';
import { getRoute, type RouteKey } from '@/i18n/routes';
import { robotsDePagina } from './indexacion';
import { SITE_NAME, getBaseUrl } from './property-seo';
import { imagenesOpenGraph } from './imagen-social';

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
  /** «JF Propiedad Raíz | Título» en vez de «Título | JF Propiedad Raíz» (solo el inicio). */
  readonly marcaPrimero?: boolean;
}

/** Metadatos de una página estática: título, descripción opcional, canonical, hreflang y robots. */
export function buildPageMetadata(input: PageSeoInput): Metadata {
  const { routeKey, locale, title, description, indexar, marcaPrimero, params = {} } = input;
  const base = getBaseUrl();
  const alternateEs = `${base}${getRoute(routeKey, 'es', params)}`;
  const alternateEn = `${base}${getRoute(routeKey, 'en', params)}`;
  const canonical = locale === 'es' ? alternateEs : alternateEn;
  const descripcion = description?.slice(0, MAX_DESCRIPCION);
  const conDescripcion = descripcion ? { description: descripcion } : {};

  const tituloCompleto = marcaPrimero ? `${SITE_NAME} | ${title}` : `${title} | ${SITE_NAME}`;
  const imagenes = imagenesOpenGraph(base);

  return {
    title: tituloCompleto,
    ...conDescripcion,
    alternates: {
      canonical,
      languages: { 'es-CO': alternateEs, en: alternateEn, 'x-default': alternateEs },
    },
    // Next no combina el openGraph del layout con el de la página: la imagen va en cada una.
    openGraph: {
      title: marcaPrimero ? tituloCompleto : title,
      ...conDescripcion,
      url: canonical,
      type: 'website',
      locale: locale === 'es' ? 'es_CO' : 'en_US',
      siteName: SITE_NAME,
      images: imagenes,
    },
    twitter: {
      card: 'summary_large_image',
      title: marcaPrimero ? tituloCompleto : title,
      ...conDescripcion,
      images: imagenes.map((i) => i.url),
    },
    robots: robotsDePagina(indexar),
  };
}
