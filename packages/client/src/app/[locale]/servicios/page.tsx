import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { setRequestLocale } from 'next-intl/server';
import { ServicesView, type ServicioTarjeta } from '@/components/services/ServicesView';
import { isLocale } from '@/i18n/config';
import { fetchActiveServicesServer } from '@/server/services';

type ServiciosPageProps = {
  params: Promise<{ locale: string }>;
};

export default async function ServiciosPage({ params }: ServiciosPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  setRequestLocale(locale);
  await connection();

  let servicios: ServicioTarjeta[] = [];
  let noDisponible = false;
  try {
    servicios = await fetchActiveServicesServer();
  } catch (error) {
    noDisponible = true;
    console.error('[servicios] No se pudieron cargar los servicios:', error);
  }

  return <ServicesView servicios={servicios} locale={locale} noDisponible={noDisponible} />;
}
