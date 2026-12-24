import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Cinzel, Plus_Jakarta_Sans } from 'next/font/google';
import '../globals.css';
import { isLocale, locales, type Locale } from '@/i18n/config';
import { loadMessages, mensajesDelCliente } from '@/i18n/messages';
import { robotsDeLaCopia } from '@/lib/indexacion';
import { imagenesOpenGraph } from '@/lib/imagen-social';
import { SITE_NAME, getBaseUrl } from '@/lib/property-seo';
import Footer from '@/components/Footer';
import LayoutWrapper from '@/components/catalog/LayoutWrapper';
import { BarraProgreso } from '@/components/BarraProgreso';

const plusJakartaSans = Plus_Jakarta_Sans({
  weight: ['400', '500'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-regola',
});

// Serif editorial de títulos y precios: un solo peso (un archivo latino, ~15 KB), precargado para
// que los títulos se vean en Cinzel desde el primer pintado. Cuesta ~0,15 s de LCP en el perfil
// móvil simulado de Lighthouse; por eso el presupuesto de LCP de las rutas internas es 3 s
// (lighthouserc.json, docs/PERFORMANCE.md).
const cinzel = Cinzel({
  weight: '400',
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-cinzel',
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

/**
 * AC7.1.2: ancho del dispositivo sin bloquear el zoom. `interactive-widget=resizes-content` hace
 * que el teclado del móvil encoja el layout en vez de taparlo (Chrome y Safari). Next.js genera la
 * única etiqueta `<meta name="viewport">`; no se escribe otra a mano.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
  // AC7.1.10: como etiqueta, el navegador lo sabe antes de cargar el CSS y no recolorea la página.
  colorScheme: 'only light',
};

export async function generateMetadata({ params }: LocaleLayoutProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const t = await getTranslations({ locale, namespace: 'meta' });
  const base = getBaseUrl();
  const imagenes = imagenesOpenGraph(base);
  // Valores por defecto (SEO y vista previa al compartir): las páginas con los suyos los reemplazan.
  return {
    metadataBase: new URL(base),
    title: t('title'),
    description: t('description'),
    openGraph: {
      title: t('title'),
      description: t('description'),
      type: 'website',
      locale: locale === 'es' ? 'es_CO' : 'en_US',
      siteName: SITE_NAME,
      images: imagenes,
    },
    twitter: {
      card: 'summary_large_image',
      title: t('title'),
      description: t('description'),
      images: imagenes.map((i) => i.url),
    },
    ...robotsDeLaCopia(),
  };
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
      className={`${plusJakartaSans.className} ${cinzel.variable}`}
      suppressHydrationWarning
    >
      <body>
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="America/Bogota">
          {/* AC7.2.1: sin Mantine global; el panel lo trae en admin/layout.tsx y los filtros del catálogo en FiltrosMantine. */}
          <BarraProgreso />
          <LayoutWrapper locale={locale} pie={<Footer locale={locale} />}>
            {children}
          </LayoutWrapper>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
