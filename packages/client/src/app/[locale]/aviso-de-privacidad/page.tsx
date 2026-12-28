import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { PaginaLegal } from '@/components/legal/PaginaLegal';
import { isLocale } from '@/i18n/config';
import { textoLegalPublico } from '@/server/legales';
import { metadatosPaginaFija } from '@/server/metadatos-pagina-fija';

type PrivacidadPageProps = {
  params: Promise<{ locale: string }>;
};

export function generateMetadata({ params }: PrivacidadPageProps) {
  return metadatosPaginaFija(params, 'privacy');
}

export default async function PrivacidadPage({ params }: PrivacidadPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const contenido = await textoLegalPublico('aviso-de-privacidad');
  return <PaginaLegal documento="aviso-de-privacidad" contenido={contenido} locale={locale} />;
}
