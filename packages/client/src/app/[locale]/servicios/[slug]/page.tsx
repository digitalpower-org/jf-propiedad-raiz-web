import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { setRequestLocale } from 'next-intl/server';
import { ServiceDetailView } from '@/components/services/ServiceDetailView';
import { isLocale, type Locale } from '@/i18n/config';
import { buildPageMetadata } from '@/lib/page-seo';
import { fetchServiceBySlugServer, type ServiceDetail } from '@/server/services';

type ServicioDetailPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

/** Una sola lectura por petición: la comparten los metadatos y la página. */
const leerServicio = cache((slug: string) => fetchServiceBySlugServer(slug));

const conTexto = (valor?: string) => !!valor?.trim();

/** AC0.4.5: la página en inglés se indexa solo con titulo, resumen y cuerpo en inglés. */
function indexable(servicio: ServiceDetail, locale: Locale): boolean {
  if (locale === 'es') return true;
  return (
    conTexto(servicio.titulo.en) && conTexto(servicio.resumen?.en) && conTexto(servicio.cuerpo?.en)
  );
}

export async function generateMetadata({ params }: ServicioDetailPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};

  await connection();
  const servicio = await leerServicio(slug);
  if (!servicio) return {};

  const elegir = (es?: string, en?: string) => (locale === 'en' && en?.trim()) || es?.trim() || '';
  const resumen = elegir(servicio.resumen?.es, servicio.resumen?.en);
  return buildPageMetadata({
    routeKey: 'serviceDetail',
    params: { slug },
    locale,
    title: elegir(servicio.titulo.es, servicio.titulo.en),
    ...(resumen ? { description: resumen } : {}),
    indexar: indexable(servicio, locale),
  });
}

export default async function ServicioDetailPage({ params }: ServicioDetailPageProps) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();

  setRequestLocale(locale);
  await connection();
  const servicio = await leerServicio(slug);
  if (!servicio) notFound();

  return <ServiceDetailView servicio={servicio} locale={locale} />;
}
