import type { MetadataRoute } from 'next';

/** Manifiesto web: nombre e íconos al añadir el sitio a la pantalla de inicio del celular. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'JF Propiedad Raíz',
    short_name: 'JF Propiedad',
    start_url: '/es',
    display: 'browser',
    background_color: '#fbfbf6',
    theme_color: '#06743e',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
