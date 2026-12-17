/**
 * Títulos de los videos de YouTube de una ficha, leídos de su oEmbed público (sin clave de API).
 *
 * La respuesta se guarda un día en la caché de datos de Next. Si YouTube no responde a tiempo,
 * el video es privado o la URL no es válida, ese título queda en `null` y la ficha usa el
 * genérico («Video 1»): un título nunca debe tumbar ni demorar la página.
 */

import 'server-only';
import { extractYouTubeId } from '@/lib/youtube';

const OEMBED = 'https://www.youtube.com/oembed';
const UN_DIA_S = 86_400;
const ESPERA_MS = 2_500;

async function tituloDe(url: string): Promise<string | null> {
  const id = extractYouTubeId(url);
  if (!id) return null;
  const consulta = new URLSearchParams({
    url: `https://www.youtube.com/watch?v=${id}`,
    format: 'json',
  });
  try {
    const res = await fetch(`${OEMBED}?${consulta}`, {
      next: { revalidate: UN_DIA_S },
      signal: AbortSignal.timeout(ESPERA_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { title?: unknown };
    const titulo = typeof body.title === 'string' ? body.title.trim() : '';
    return titulo || null;
  } catch {
    return null;
  }
}

export function obtenerTitulosVideos(urls: readonly string[]): Promise<(string | null)[]> {
  return Promise.all(urls.map(tituloDe));
}
