import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/server/backend-url', () => ({
  backendUrl: (p: string) => `http://backend.test${p}`,
}));
vi.mock('@/server/config/server-config', () => ({ env: { BFF_INTERNAL_KEY: 'key-test' } }));

import { fetchActiveServicesServer, fetchServiceBySlugServer } from './services';

// Las lecturas públicas reenvían la IP del visitante (cabeceras-lectura.ts); fuera de una petición
// de Next no hay headers(), así que se simula sin IP.
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (items: unknown[]) => reply(200, { success: true, data: { items } });
const svc = (over: Record<string, unknown> = {}) => ({
  id: 'x',
  slug: 'asesoria-legal',
  status: 'ACTIVE',
  orden: 1,
  titulo: { es: 'Asesoría Legal', en: 'Legal Advisory' },
  resumen: { es: 'Resumen', en: 'Summary' },
  cuerpo: { es: 'Cuerpo es', en: 'Body en' },
  ...over,
});

describe('fetchServiceBySlugServer (detalle, AC5.1.2/AC5.1.3)', () => {
  const detalle = (over: Record<string, unknown> = {}) =>
    reply(200, { success: true, data: svc({ fotos: [], ...over }) });

  it('lee el endpoint de detalle con la llave interna y devuelve cuerpo y fotos', async () => {
    fetchMock.mockResolvedValue(detalle());

    const result = await fetchServiceBySlugServer('asesoria-legal');

    expect(result?.cuerpo).toEqual({ es: 'Cuerpo es', en: 'Body en' });
    expect(result?.titulo.en).toBe('Legal Advisory');
    expect(result?.fotos).toEqual([]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://backend.test/api/v1/services/asesoria-legal');
    expect((init.headers as Record<string, string>)['X-Internal-Key']).toBe('key-test');
  });

  it('codifica el slug en la URL', async () => {
    fetchMock.mockResolvedValue(reply(404, { success: false }));
    await fetchServiceBySlugServer('a/b c');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://backend.test/api/v1/services/a%2Fb%20c');
  });

  it('devuelve null si el backend responde 404 (inexistente, HIDDEN o DELETED)', async () => {
    fetchMock.mockResolvedValue(reply(404, { success: false }));
    expect(await fetchServiceBySlugServer('no-existe-xyz')).toBeNull();
  });

  it('devuelve null si el detalle no está ACTIVE (defensa en profundidad)', async () => {
    fetchMock.mockResolvedValue(detalle({ status: 'HIDDEN' }));
    expect(await fetchServiceBySlugServer('asesoria-legal')).toBeNull();
  });

  it('lanza (no devuelve null) si el backend falla', async () => {
    fetchMock.mockResolvedValue(reply(500, { success: false }));
    await expect(fetchServiceBySlugServer('asesoria-legal')).rejects.toThrow('500');
  });
});

describe('fetchActiveServicesServer', () => {
  it('conserva la foto principal de la tarjeta (AC5.1.5)', async () => {
    const portada = [{ clave: 'f-320.webp', ancho: 320 }];
    fetchMock.mockResolvedValue(ok([svc({ portada })]));
    expect((await fetchActiveServicesServer())[0]?.portada).toEqual(portada);
  });

  it('ordena por orden y descarta los que no se pueden mostrar', async () => {
    fetchMock.mockResolvedValue(
      ok([
        svc({ slug: 'b', orden: 2 }),
        svc({ slug: 'a', orden: 1 }),
        svc({ slug: '', orden: 3 }),
        svc({ slug: 'sin-titulo', titulo: undefined }),
        svc({ slug: 'sin-orden', orden: undefined }),
      ]),
    );
    const result = await fetchActiveServicesServer();
    expect(result.map((s) => s.slug)).toEqual(['a', 'b']);
  });

  it('lanza si data.items no es un arreglo', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: {} }));
    await expect(fetchActiveServicesServer()).rejects.toThrow('inesperada');
  });

  it('lanza si success es false', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: false, data: { items: [] } }));
    await expect(fetchActiveServicesServer()).rejects.toThrow('inesperada');
  });
});
