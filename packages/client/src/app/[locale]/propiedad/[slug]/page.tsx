import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { getRoute } from '@/i18n/routes';
import { isLocale } from '@/i18n/config';
import { fetchPropertyDetailServer } from '@/server/property-detail';
import { obtenerTitulosVideos } from '@/server/titulos-videos';
import { getOperacionLabel } from '@/components/catalog/operacion-label';
import { buildPropertyJsonLd, buildPropertyMetadata, getBaseUrl } from '@/lib/property-seo';
import { pickTranslatable } from '@/lib/translatable';
import { VolverMovil } from '@/components/VolverMovil';
import { JsonLd } from '@/components/seo/JsonLd';

import { cache } from 'react';
import { FichaInmueble } from '@/components/catalog/FichaInmueble';
import styles from '@/components/catalog/FichaInmueble.module.css';

type PropiedadDetailPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

// cache(): metadatos y página comparten una sola consulta por petición.
const fetchProperty = cache(fetchPropertyDetailServer);

const RUTA_OPERACION = {
  VENTA: 'sale',
  ALQUILER: 'rent',
  PROYECTO_SOBRE_PLANOS: 'projects',
} as const;

async function fetchPropertyOrNotFound(slug: string) {
  const property = await fetchProperty(slug);
  if (!property) notFound();
  return property;
}

export async function generateMetadata({ params }: PropiedadDetailPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};

  const property = await fetchPropertyOrNotFound(slug);
  if (property.status !== 'ACTIVE') return {};

  return buildPropertyMetadata({ property, locale, slug, baseUrl: getBaseUrl() });
}

export default async function PropiedadDetailPage({ params }: PropiedadDetailPageProps) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();

  setRequestLocale(locale);

  const tProperty = await getTranslations('property');

  const property = await fetchPropertyOrNotFound(slug);
  if (property.status !== 'ACTIVE') notFound();

  const baseUrl = getBaseUrl();
  const titulo = pickTranslatable(property.titulo, locale);

  const jsonLd = buildPropertyJsonLd({ property, locale, slug, baseUrl });
  const titulosVideos = await obtenerTitulosVideos(
    (property.videos ?? []).filter((v): v is string => v !== undefined),
  );

  return (
    <main className={styles.page}>
      <JsonLd data={jsonLd} />
      <div className={styles.main}>
        <div className={styles.migas}>
          <VolverMovil destino={RUTA_OPERACION[property.operacion]} locale={locale} />
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <ol className={styles.breadcrumbList}>
              <li>
                <a href={getRoute('home', locale)}>{tProperty('breadcrumbHome')}</a>
              </li>
              <li>
                <a href={getRoute(RUTA_OPERACION[property.operacion], locale)}>
                  {getOperacionLabel(property.operacion, locale)}
                </a>
              </li>
              <li aria-current="page">{titulo}</li>
            </ol>
          </nav>
        </div>

        <FichaInmueble property={property} locale={locale} titulosVideos={titulosVideos}>
          <nav className={styles.langSwitcher} aria-label="Cambiar idioma">
            <a
              href={getRoute('property', locale === 'es' ? 'en' : 'es', { slug })}
              hrefLang={locale === 'es' ? 'en' : 'es-CO'}
              lang={locale === 'es' ? 'en' : 'es'}
              className={styles.langLink}
            >
              {tProperty('langSwitcher')}
            </a>
          </nav>
        </FichaInmueble>
      </div>
    </main>
  );
}
