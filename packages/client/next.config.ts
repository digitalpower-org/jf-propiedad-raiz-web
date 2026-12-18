import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { cabecerasDeLaCopia } from './src/lib/indexacion';
import { cabecerasDeSeguridad } from './src/lib/cabeceras-seguridad';
import { cabecerasDeCacheEstatica } from './src/lib/cache-estaticos';

const nextConfig: NextConfig = {
  // AC7.3.10: Prohibido /_next/image; usar loader propio a R2 o images.unoptimized
  // Las imágenes ya vienen optimizadas (WebP derivados 320, 640, 1280, 2048) desde R2
  images: {
    unoptimized: true,
  },
  // AC1.11.3: la tarjeta se pinta también en el navegador, donde `process.env.NEW_FLAG_DAYS`
  // no existe salvo que se inyecte al compilar. Vacío = valor por defecto (30 días).
  env: {
    NEW_FLAG_DAYS: process.env.NEW_FLAG_DAYS ?? '',
  },
  // Cabeceras de seguridad (MT6.2) y, en la copia de prueba (NEXT_PUBLIC_NOINDEX),
  // `X-Robots-Tag: noindex` en todas las respuestas, y caché larga de `public/` (cache-estaticos.ts).
  async headers() {
    return [...cabecerasDeSeguridad(), ...cabecerasDeLaCopia(), ...cabecerasDeCacheEstatica()];
  },
  // Rewrites para rutas traducidas: las carpetas físicas están en español
  // (venta, alquiler, etc.) pero las URLs en inglés usan los segmentos
  // traducidos (sale, rent, etc.) definidos en src/i18n/routes.ts.
  async redirects() {
    return [
      { source: '/admin', destination: '/es/admin/login', permanent: false },
      { source: '/admin/:path*', destination: '/es/admin/login', permanent: false },
    ];
  },
  async rewrites() {
    // Con una base relativa (emulador local, `/jf-media`) el navegador pide las
    // imágenes al mismo origen y Next las reenvía a MinIO. Así cargan igual
    // desde localhost que desde el celular en la LAN, sin fijar la IP local.
    // En producción la base es el dominio público de R2 y no hay rewrite.
    const mediaBase = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '').trim().replace(/\/+$/, '');
    const mediaProxy = mediaBase.startsWith('/')
      ? [
          {
            source: `${mediaBase}/:path*`,
            destination: 'http://127.0.0.1:9000/jf-media/:path*',
          },
        ]
      : [];
    return [
      ...mediaProxy,
      // Rutas sin idioma válido (`/xyz/abc`, `/fr/venta`): caen en `[locale]` y Next mostraría su
      // 404 por defecto. Se mandan a una ruta inexistente en español, que responde 404 con la
      // página propia (`[locale]/not-found.tsx`, con menú y pie). No toca `/api` (lo cierra el
      // proxy), `/_next` ni archivos con extensión (públicos o generados).
      {
        source: '/:primero((?!(?:es|en|api|_next)(?:/|$))[^/.]+)/:resto*',
        destination: '/es/pagina-no-encontrada',
      },
      { source: '/en/sale', destination: '/en/venta' },
      { source: '/en/rent', destination: '/en/alquiler' },
      { source: '/en/projects', destination: '/en/proyectos' },
      { source: '/en/services', destination: '/en/servicios' },
      { source: '/en/services/:slug*', destination: '/en/servicios/:slug*' },
      { source: '/en/property/:slug*', destination: '/en/propiedad/:slug*' },
      { source: '/en/about-us', destination: '/en/nosotros' },
      { source: '/en/list-your-property', destination: '/en/consigne-su-propiedad' },
      { source: '/en/contact', destination: '/en/contacto' },
      { source: '/en/privacy-notice', destination: '/en/aviso-de-privacidad' },
      { source: '/en/data-processing-policy', destination: '/en/politica-de-tratamiento-de-datos' },
      { source: '/en/terms', destination: '/en/terminos' },
    ];
  },
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(nextConfig);
