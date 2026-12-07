import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Plus_Jakarta_Sans } from 'next/font/google';
// AC7.2.1: solo el CSS de los componentes de Mantine que usan las páginas públicas (el completo
// pesa ~42 KB y bloquea el primer pintado). El panel carga el completo en admin/layout.tsx.
import '@mantine/core/styles/baseline.css';
import '@mantine/core/styles/default-css-variables.css';
import '@mantine/core/styles/global.css';
import '@mantine/core/styles/UnstyledButton.css';
import '@mantine/core/styles/Button.css';
import '@mantine/core/styles/Loader.css';
import '@mantine/core/styles/Input.css';
import '@mantine/core/styles/Combobox.css';
import '@mantine/core/styles/Popover.css';
import '@mantine/core/styles/ScrollArea.css';
import '@mantine/core/styles/CloseButton.css';
import '@mantine/core/styles/Checkbox.css';
import '@mantine/core/styles/CheckboxIndicator.css';
import '@mantine/core/styles/InlineInput.css';
import '@mantine/core/styles/Chip.css';
import '@mantine/core/styles/Divider.css';
import '@mantine/core/styles/Grid.css';
import '@mantine/core/styles/Group.css';
import '@mantine/core/styles/Text.css';
import '@mantine/core/styles/Skeleton.css';
import '@mantine/core/styles/NumberInput.css';
import '@mantine/core/styles/Progress.css';
import '@mantine/nprogress/styles.css';
import { ColorSchemeScript, MantineProvider, createTheme } from '@mantine/core';
import { NavigationProgress } from '@mantine/nprogress';

import '../globals.css';
import { isLocale, locales, type Locale } from '@/i18n/config';
import { loadMessages } from '@/i18n/messages';
import { robotsDeLaCopia } from '@/lib/indexacion';
import LayoutWrapper from '@/components/catalog/LayoutWrapper';

const plusJakartaSans = Plus_Jakarta_Sans({
  weight: ['400', '500'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-regola',
});

const theme = createTheme({
  primaryColor: 'myGreen',
  fontFamily: plusJakartaSans.style.fontFamily ?? 'Plus Jakarta Sans, sans-serif',
  colors: {
    myGreen: [
      '#e8f5ee',
      '#d1ebdc',
      '#a3d6ba',
      '#72c096',
      '#48ad78',
      '#1f9a5c',
      '#06743e',
      '#035028',
      '#023c1b',
      '#013014',
    ],
  },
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

  // Solo el diccionario del idioma activo llega al navegador (AC7.2.4).
  const messages = await loadMessages(locale);

  return (
    <html
      lang={locale === 'es' ? 'es-CO' : 'en'}
      className={plusJakartaSans.className}
      suppressHydrationWarning
    >
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <ColorSchemeScript />
      </head>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="America/Bogota">
          <MantineProvider theme={theme}>
            <NavigationProgress color="#d3a247" aria-hidden="true" />
            <LayoutWrapper locale={locale}>{children}</LayoutWrapper>
          </MantineProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
