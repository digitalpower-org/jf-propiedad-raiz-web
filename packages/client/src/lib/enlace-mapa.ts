/** Tope defensivo: un enlace largo de Google Maps ronda los 500 caracteres. */
const LARGO_MAXIMO = 2048;

/**
 * Misma regla que el backend (`enlace-mapa.ts` de functions, AC1.7.13 y AC4.1.12): `https` y solo dominios de Google Maps, porque la
 * ficha pública lo abre tal cual. No admite usuario, puerto ni el enlace de inserción
 * (`/maps/embed`), que no abre como página. No se consulta: solo se revisa la forma.
 */
export function esEnlaceGoogleMaps(url: string): boolean {
  if (url.length > LARGO_MAXIMO || /\s/.test(url) || !URL.canParse(url)) return false;
  const { protocol, username, password, port, hostname, pathname } = new URL(url);
  if (protocol !== 'https:' || username || password || port) return false;
  if (hostname === 'maps.app.goo.gl') return pathname.length > 1;
  if (hostname === 'goo.gl') return /^\/maps\/./.test(pathname);
  if (/^maps\.google\.com(\.co)?$/.test(hostname)) return !pathname.startsWith('/maps/embed');
  if (!/^(www\.)?google\.com(\.co)?$/.test(hostname)) return false;
  return /^\/maps(\/|$)/.test(pathname) && !pathname.startsWith('/maps/embed');
}
