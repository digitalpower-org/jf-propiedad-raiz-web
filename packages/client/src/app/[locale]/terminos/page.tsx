import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { PaginaLegal } from '@/components/legal/PaginaLegal';
import { isLocale } from '@/i18n/config';
import { textoLegalPublico } from '@/server/legales';
import { metadatosPaginaFija } from '@/server/metadatos-pagina-fija';

type TermsPageProps = {
  params: Promise<{ locale: string }>;
};

export function generateMetadata({ params }: TermsPageProps) {
  return metadatosPaginaFija(params, 'terms');
}

export default async function TermsPage({ params }: TermsPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const contenido = await textoLegalPublico('terminos');
  return <PaginaLegal documento="terminos" contenido={contenido} locale={locale} />;
}
