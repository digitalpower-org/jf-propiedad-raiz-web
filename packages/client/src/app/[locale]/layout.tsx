import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Plus_Jakarta_Sans } from 'next/font/google';
import '../globals.css';
import { isLocale, locales, type Locale } from '@/i18n/config';
import { loadMessages, mensajesDelCliente } from '@/i18n/messages';
import { robotsDeLaCopia } from '@/lib/indexacion';
import LayoutWrapper from '@/components/catalog/LayoutWrapper';
import { BarraProgreso } from '@/components/BarraProgreso';

const plusJakartaSans = Plus_Jakarta_Sans({
  weight: ['400', '500'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-regola',
});

type LocaleLayoutProps = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

export function generateStaticParams(): { locale: string }[] {
  return locales.map((locale) => ({ locale }));
}

/** Un idioma no soportado (`/fr/...`) responde 404 (AC0.4.2). */
export const dynamicParams = false;

export async function generateMetadata({ params }: LocaleLayoutProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const t = await getTranslations({ locale, namespace: 'meta' });
  // Descripción por defecto (SEO): las páginas con la suya la reemplazan.
  return { title: t('title'), description: t('description'), ...robotsDeLaCopia() };
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  // Habilita el render estático y fija el idioma para las APIs de next-intl.
  setRequestLocale(locale);

  // Solo el diccionario del idioma activo llega al navegador (AC7.2.4), sin los textos legales,
  // que leen solo páginas de servidor (AC7.2.1).
  const messages = mensajesDelCliente(await loadMessages(locale));

  return (
    <html
      lang={locale === 'es' ? 'es-CO' : 'en'}
      className={plusJakartaSans.className}
      suppressHydrationWarning
    >
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="America/Bogota">
          {/* AC7.2.1: sin Mantine en las páginas públicas; el panel lo trae en admin/layout.tsx. */}
          <BarraProgreso />
          <LayoutWrapper locale={locale}>{children}</LayoutWrapper>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
