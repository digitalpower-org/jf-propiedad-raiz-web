import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { obtenerTitulosVideos } from './titulos-videos';

const respuesta = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('obtenerTitulosVideos', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('consulta el oEmbed con la URL canónica y devuelve el título', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(200, { title: '  Casa en Medellín ' }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await obtenerTitulosVideos(['https://youtu.be/abc123'])).toEqual(['Casa en Medellín']);
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://www.youtube.com/oembed');
    expect(url.searchParams.get('url')).toBe('https://www.youtube.com/watch?v=abc123');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ next: { revalidate: 86_400 } });
  });

  it('devuelve null si YouTube falla, no responde o la URL no es de YouTube', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respuesta(404, {}))
      .mockRejectedValueOnce(new DOMException('tiempo', 'TimeoutError'))
      .mockResolvedValueOnce(respuesta(200, { title: 42 }));
    vi.stubGlobal('fetch', fetchMock);

    const titulos = await obtenerTitulosVideos([
      'https://youtu.be/privado',
      'https://youtu.be/lento',
      'https://youtu.be/raro',
      'https://vimeo.com/123',
    ]);
    expect(titulos).toEqual([null, null, null, null]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
