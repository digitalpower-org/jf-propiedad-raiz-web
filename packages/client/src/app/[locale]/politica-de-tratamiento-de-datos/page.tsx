import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { PaginaLegal } from '@/components/legal/PaginaLegal';
import { isLocale } from '@/i18n/config';
import { textoLegalPublico } from '@/server/legales';
import { metadatosPaginaFija } from '@/server/metadatos-pagina-fija';

type DataProcessingPageProps = {
  params: Promise<{ locale: string }>;
};

export function generateMetadata({ params }: DataProcessingPageProps) {
  return metadatosPaginaFija(params, 'dataPolicy');
}

export default async function DataProcessingPage({ params }: DataProcessingPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const contenido = await textoLegalPublico('politica-de-tratamiento-de-datos');
  return (
    <PaginaLegal
      documento="politica-de-tratamiento-de-datos"
      contenido={contenido}
      locale={locale}
    />
  );
}
