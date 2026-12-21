/**
 * SEO de la ficha pública (AC2.7): metadatos y JSON-LD como funciones puras,
 * para poder probarlas sin levantar Next.
 */

import type { Metadata } from 'next';
import type { PropertyDetail, Translatable } from '@jf/shared-types';
import { getRoute } from '@/i18n/routes';
import { robotsDePagina } from './indexacion';
import { urlMedia } from './media-url';
import { IMAGEN_SOCIAL } from './imagen-social';
import { pickTranslatable } from './translatable';

export type SeoLocale = 'es' | 'en';

export const SITE_NAME = 'JF Propiedad Raíz';

export function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL || 'https://jfpropiedadraiz.com';
}

export interface PropertySeoInput {
  property: PropertyDetail;
  locale: SeoLocale;
  slug: string;
  baseUrl: string;
}

/** Open Graph exige URL absoluta: si el medio sale relativo (sin dominio de medios), se le pone el del sitio. */
const absoluta = (url: string, baseUrl: string) =>
  /^https?:\/\//.test(url) ? url : `${baseUrl}${url}`;

/** La versión en inglés se indexa si el título, y la descripción cuando existe, están en inglés. */
function traducidoAlIngles(property: PropertyDetail): boolean {
  const descripcion: Translatable | undefined = property.descripcion;
  return Boolean(property.titulo.en) && (!descripcion?.es || Boolean(descripcion.en));
}

function resolveSeoBasics({ property, locale, slug, baseUrl }: PropertySeoInput) {
  const titulo = property.titulo[locale] ?? property.titulo.es ?? '';
  // La descripción es opcional en el contrato (openapi): un inmueble puede no tenerla.
  const descripcion = pickTranslatable(property.descripcion, locale);
  const derivados = property.fotos?.[0]?.derivados;
  const portada = derivados?.[2]?.clave ?? derivados?.[1]?.clave ?? derivados?.[0]?.clave;

  return {
    titulo,
    descripcion,
    canonicalUrl: `${baseUrl}${getRoute('property', locale, { slug })}`,
    alternateEs: `${baseUrl}${getRoute('property', 'es', { slug })}`,
    alternateEn: `${baseUrl}${getRoute('property', 'en', { slug })}`,
    imageUrl: portada ? absoluta(urlMedia(portada), baseUrl) : `${baseUrl}${IMAGEN_SOCIAL.ruta}`,
    conPortada: Boolean(portada),
  };
}

/** JSON-LD de la ficha (AC2.7.6): sin claves `undefined`, con idioma y país. */
export function buildPropertyJsonLd(input: PropertySeoInput): Record<string, unknown> {
  const { property, locale, baseUrl } = input;
  const { titulo, descripcion, canonicalUrl, imageUrl } = resolveSeoBasics(input);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: titulo,
    description: descripcion,
    url: canonicalUrl,
    image: imageUrl,
    offers: {
      '@type': 'Offer',
      price: property.precio,
      priceCurrency: 'COP',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        priceCurrency: 'COP',
        price: property.precio,
      },
      availability: 'https://schema.org/InStock',
    },
    address: {
      '@type': 'PostalAddress',
      addressLocality: property.municipio,
      addressRegion: property.departamento,
      addressCountry: 'CO',
    },
    floorSize: property.areaConstruida
      ? { '@type': 'QuantitativeValue', value: property.areaConstruida, unitCode: 'MTK' }
      : undefined,
    numberOfRooms: property.dormitorios,
    numberOfBathroomsTotal: property.banos,
    inLanguage: locale === 'es' ? 'es-CO' : 'en',
    publisher: { '@type': 'Organization', name: SITE_NAME, url: baseUrl },
  };

  // Elimina las claves undefined: el JSON-LD final no debe contenerlas.
  return JSON.parse(JSON.stringify(jsonLd)) as Record<string, unknown>;
}

/** Serializa para incrustar en <script>: escapa `<` para que no cierre la etiqueta. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** Metadatos de la ficha (AC2.7.1/2.7.2/2.7.3): título, canonical, hreflang, OG, Twitter. */
export function buildPropertyMetadata(input: PropertySeoInput): Metadata {
  const { property, locale } = input;
  const { titulo, descripcion, canonicalUrl, alternateEs, alternateEn, imageUrl, conPortada } =
    resolveSeoBasics(input);

  return {
    title: `${titulo} | ${SITE_NAME}`,
    description: descripcion.slice(0, 160),
    alternates: {
      canonical: canonicalUrl,
      languages: {
        'es-CO': alternateEs,
        en: alternateEn,
        'x-default': alternateEs,
      },
    },
    openGraph: {
      title: titulo,
      description: descripcion.slice(0, 160),
      url: canonicalUrl,
      type: 'website',
      locale: locale === 'es' ? 'es_CO' : 'en_US',
      siteName: SITE_NAME,
      // Sin foto, la imagen genérica del sitio (1200×630); con foto, el derivado grande (1280×720).
      images: [
        conPortada
          ? { url: imageUrl, width: 1280, height: 720, alt: titulo }
          : { url: imageUrl, width: IMAGEN_SOCIAL.ancho, height: IMAGEN_SOCIAL.alto, alt: titulo },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: titulo,
      description: descripcion.slice(0, 160),
      images: [imageUrl],
    },
    robots: robotsDePagina(locale === 'es' || traducidoAlIngles(property)),
  };
}
