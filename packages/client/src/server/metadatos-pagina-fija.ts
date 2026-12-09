/**
 * Metadatos de las páginas públicas sin datos del backend (inicio, listados, contacto,
 * consignación y legales): título y descripción en el idioma de la visita, canonical, hreflang y
 * robots (AC2.7.1, AC2.7.2). Sin esto heredaban el título y la descripción genéricos de la raíz,
 * sin canonical ni alternativas de idioma.
 */

import 'server-only';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { isLocale } from '@/i18n/config';
import { buildPageMetadata } from '@/lib/page-seo';

export type PaginaFija =
  | 'home'
  | 'sale'
  | 'rent'
  | 'projects'
  | 'contact'
  | 'consign'
  | 'terms'
  | 'privacy'
  | 'dataPolicy';

/** Clave del título: el mismo `h1` de la página, salvo el inicio, cuyo `h1` es un lema. */
const TITULO = {
  home: 'seo.home.title',
  sale: 'sale.title',
  rent: 'rent.title',
  projects: 'projects.title',
  contact: 'contact.title',
  consign: 'consign.title',
  terms: 'terms.title',
  privacy: 'privacy.title',
  dataPolicy: 'dataProcessing.title',
} as const satisfies Record<PaginaFija, string>;

export async function metadatosPaginaFija(
  params: Promise<{ locale: string }>,
  pagina: PaginaFija,
): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const t = await getTranslations({ locale });
  return buildPageMetadata({
    routeKey: pagina,
    locale,
    title: t(TITULO[pagina]),
    description: t(`seo.${pagina}.description`),
    indexar: true,
    // En la pestaña y al compartir el inicio se lee primero la marca.
    marcaPrimero: pagina === 'home',
  });
}
