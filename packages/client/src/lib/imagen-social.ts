/**
 * Imagen por defecto al compartir un enlace (WhatsApp, Facebook, LinkedIn, X): foto del hero con
 * el logo y el nombre, 1200×630 (proporción 1,91:1 que piden Open Graph y las tarjetas grandes de X).
 * Las fichas usan su foto de portada; el resto de páginas, esta.
 */
export const IMAGEN_SOCIAL = { ruta: '/og-default.jpg', ancho: 1200, alto: 630 } as const;

export const ALT_IMAGEN_SOCIAL = 'JF Propiedad Raíz';

/** Entrada `images` de Open Graph con URL absoluta. */
export function imagenesOpenGraph(baseUrl: string) {
  return [
    {
      url: `${baseUrl}${IMAGEN_SOCIAL.ruta}`,
      width: IMAGEN_SOCIAL.ancho,
      height: IMAGEN_SOCIAL.alto,
      alt: ALT_IMAGEN_SOCIAL,
    },
  ];
}
