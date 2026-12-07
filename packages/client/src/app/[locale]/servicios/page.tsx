import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ServicesView, type ServicioTarjeta } from '@/components/services/ServicesView';
import { isLocale } from '@/i18n/config';
import { buildPageMetadata } from '@/lib/page-seo';
import { fetchActiveServicesServer } from '@/server/services';

type ServiciosPageProps = {
  params: Promise<{ locale: string }>;
};

/** Una sola lectura por petición: la comparten los metadatos y la página. */
const leerServicios = cache(
  async (): Promise<{ servicios: ServicioTarjeta[]; noDisponible: boolean }> => {
    try {
      return { servicios: await fetchActiveServicesServer(), noDisponible: false };
    } catch (error) {
      console.error('[servicios] No se pudieron cargar los servicios:', error);
      return { servicios: [], noDisponible: true };
    }
  },
);

export async function generateMetadata({ params }: ServiciosPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  await connection();
  const [t, { noDisponible }] = await Promise.all([
    getTranslations({ locale, namespace: 'nav' }),
    leerServicios(),
  ]);
  return buildPageMetadata({
    routeKey: 'services',
    locale,
    title: t('services'),
    indexar: !noDisponible,
  });
}

export default async function ServiciosPage({ params }: ServiciosPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  setRequestLocale(locale);
  await connection();
  const { servicios, noDisponible } = await leerServicios();

  return <ServicesView servicios={servicios} locale={locale} noDisponible={noDisponible} />;
}
