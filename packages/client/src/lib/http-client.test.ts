import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api-error';
import { TIEMPO_ESCRITURA_MS, TIEMPO_LECTURA_MS, httpClient } from './http-client';

/** fetch falso que respeta la señal de cancelación, como el real. */
function fetchQueEspera() {
  return vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolver, rechazar) => {
        init?.signal?.addEventListener('abort', () =>
          rechazar(new DOMException('aborted', 'AbortError')),
        );
      }),
  );
}

const respuesta = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('httpClient', () => {
  it('devuelve el sobre de éxito y envía la cookie de sesión', async () => {
    const fetch = vi.fn(async () => respuesta({ success: true, data: { ok: 1 } }));
    vi.stubGlobal('fetch', fetch);

    await expect(httpClient('/api/x')).resolves.toEqual({ success: true, data: { ok: 1 } });
    expect(fetch).toHaveBeenCalledWith(
      '/api/x',
      expect.objectContaining({ credentials: 'same-origin' }),
    );
  });

  it('convierte el sobre de error en ApiError con código y requestId (AC5.4.1)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        respuesta(
          { success: false, data: { code: 'CONFLICT', requestId: 'r1' }, message: 'x' },
          409,
        ),
      ),
    );
    await expect(httpClient('/api/x')).rejects.toMatchObject({
      code: 'CONFLICT',
      requestId: 'r1',
      status: 409,
    });
  });

  it('un 401 lleva al login del idioma actual (AC5.4.7)', async () => {
    const replace = vi.fn();
    vi.stubGlobal('window', { location: { pathname: '/en/admin/propiedades', replace } });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respuesta({}, 401)),
    );
    await expect(httpClient('/api/x')).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
    expect(replace).toHaveBeenCalledWith('/en/admin/login');
  });

  it('un fallo de red es INTERNAL con status 0, sin texto técnico', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(httpClient('/api/x')).rejects.toMatchObject({ code: 'INTERNAL', status: 0 });
  });
});

describe('httpClient | tiempo límite (AC7.4.10)', () => {
  it('una lectura que pasa de 15 s termina en TIMEOUT', async () => {
    vi.stubGlobal('fetch', fetchQueEspera());
    const promesa = httpClient('/api/x');
    const resultado = expect(promesa).rejects.toMatchObject({ code: 'TIMEOUT', status: 0 });

    await vi.advanceTimersByTimeAsync(TIEMPO_LECTURA_MS - 1);
    await vi.advanceTimersByTimeAsync(1);
    await resultado;
  });

  it('una lectura que responde antes de 15 s no se corta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolver) =>
            setTimeout(() => resolver(respuesta({ success: true, data: 1 })), 14_000),
          ),
      ),
    );
    const promesa = httpClient('/api/x');
    await vi.advanceTimersByTimeAsync(14_000);
    await expect(promesa).resolves.toEqual({ success: true, data: 1 });
  });

  it('una escritura espera hasta 30 s y se puede fijar otro tiempo', async () => {
    vi.stubGlobal('fetch', fetchQueEspera());
    let resuelta = false;
    const escritura = httpClient('/api/x', { method: 'PUT' }).catch((e: ApiError) => {
      resuelta = true;
      return e;
    });
    await vi.advanceTimersByTimeAsync(TIEMPO_LECTURA_MS);
    expect(resuelta).toBe(false);
    await vi.advanceTimersByTimeAsync(TIEMPO_ESCRITURA_MS - TIEMPO_LECTURA_MS);
    await expect(escritura).resolves.toMatchObject({ code: 'TIMEOUT' });

    const corta = httpClient('/api/y', { timeoutMs: 1_000 });
    const esperado = expect(corta).rejects.toMatchObject({ code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(1_000);
    await esperado;
  });

  it('si quien llama cancela, no se informa como tiempo agotado', async () => {
    vi.stubGlobal('fetch', fetchQueEspera());
    const control = new AbortController();
    const promesa = httpClient('/api/x', { signal: control.signal });
    control.abort();
    await expect(promesa).rejects.toMatchObject({ code: 'INTERNAL' });
  });
});
