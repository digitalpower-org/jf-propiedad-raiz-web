/**
 * Cabeceras de seguridad de todas las respuestas (MT6.2, revisión de seguridad B2).
 *
 * - `frame-ancestors 'none'` + `X-Frame-Options: DENY`: ningún sitio puede meter el panel ni las
 *   páginas en un iframe (clickjacking).
 * - `nosniff`: el navegador no adivina tipos; un JSON o una imagen nunca se ejecutan como script.
 * - `Referrer-Policy`: a otros sitios (YouTube, WhatsApp) solo llega el origen, no la ruta.
 * - `Permissions-Policy`: el sitio no usa cámara, micrófono ni ubicación.
 * - HSTS sin `includeSubDomains`: el dominio aún convive con subdominios de cPanel (correo).
 *
 * La CSP completa va primero en modo solo reporte: Next, Mantine y el visor 360° usan estilos y
 * scripts en línea, y una política estricta mal calibrada rompería páginas. Las violaciones se ven
 * en la consola del navegador; cuando no aparezcan se pasa a `Content-Security-Policy`.
 */

// `next dev` evalúa código (React en desarrollo); en producción no hace falta.
const EVAL_DESARROLLO = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '';

const CSP_REPORTE = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${EVAL_DESARROLLO} https://apis.google.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  // R2 (subidas firmadas, imágenes) y Firebase Auth del panel.
  "connect-src 'self' https:",
  'frame-src https://www.youtube-nocookie.com https://*.firebaseapp.com https://accounts.google.com',
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export const CABECERAS_SEGURIDAD: readonly { key: string; value: string }[] = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'Content-Security-Policy-Report-Only', value: CSP_REPORTE },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
];

/** Para `headers()` de `next.config.ts`: todas las rutas. */
export function cabecerasDeSeguridad() {
  return [{ source: '/:path*', headers: [...CABECERAS_SEGURIDAD] }];
}
