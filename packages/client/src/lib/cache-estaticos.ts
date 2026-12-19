/**
 * Caché de los archivos de `public/` (video del hero, imagen del hero, logo, íconos).
 *
 * Sin esta regla Next los sirve con `max-age=0`: el CDN de App Hosting no los guarda y cada
 * visitante nuevo baja el video (~3,7 MB) desde Cloud Run. Con caché de un año e `immutable` los
 * sirve el CDN y el navegador no vuelve a preguntar.
 *
 * Regla: un archivo de `public/videos` o `public/images` NUNCA se reemplaza con el mismo nombre.
 * Si cambia el contenido, se sube con otro nombre (`hero-2.mp4`) y se actualiza la referencia;
 * si no, quien ya lo tenga en caché seguirá viendo el anterior hasta un año.
 *
 * Los íconos de la app (`public/icons`) llevan una semana, porque el manifiesto los pide por
 * nombre fijo.
 */
export const CACHE_INMUTABLE = 'public, max-age=31536000, immutable';
export const CACHE_ICONOS = 'public, max-age=604800';

export function cabecerasDeCacheEstatica() {
  return [
    { source: '/videos/:path*', headers: [{ key: 'Cache-Control', value: CACHE_INMUTABLE }] },
    { source: '/images/:path*', headers: [{ key: 'Cache-Control', value: CACHE_INMUTABLE }] },
    { source: '/icons/:path*', headers: [{ key: 'Cache-Control', value: CACHE_ICONOS }] },
  ];
}
