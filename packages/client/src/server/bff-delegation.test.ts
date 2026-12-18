/**
 * MT1.1 — BFF y seguridad interna (AC1.3.1, AC1.3.2, AC1.3.5, AC1.3.6).
 *
 * Verifica que:
 * 1. Toda ruta con internalPath reenvía a functionsBaseUrl con X-Internal-Key
 *    correcto y sin reenviar cookie/authorization del cliente (AC1.3.2, AC1.3.5).
 * 2. Toda ruta con auth: 'session' responde 401 sin llamar al backend cuando
 *    no hay cookie válida (AC1.3.1).
 * 3. Toda ruta con auth: 'internal' exige X-Internal-Key válida (AC1.3.6).
 */

import { NextRequest, NextResponse } from 'next/server';
import { afterEach, beforeAll, beforeEach, describe, expect, it, test, vi } from 'vitest';

import { ROUTES } from './routes';

vi.mock('server-only', () => ({ default: undefined }));

const INTERNAL_KEY = 'test-key-with-at-least-32-chars!!!';
const SECRET = 'test-secret-with-at-least-32-chars!!!';

beforeAll(() => {
  process.env.BFF_INTERNAL_KEY = INTERNAL_KEY;
  process.env.SESSION_JWT_SECRET = SECRET;
  process.env.SESSION_JWT_SECRET_PREVIOUS = '';
  process.env.SESSION_TTL = '3900';
  process.env.SESSION_SKEW = '60';
  process.env.FUNCTIONS_BASE_URL = 'https://functions.test';
});

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function load() {
  vi.resetModules();
  const { bffRoute } = await import('./bff-helper');
  const { signSession } = await import('./session/jwt');
  const { delegateToBackend } = await import('./bff-helper');
  return { bffRoute, delegateToBackend, jwt: { signSession } };
}

function request(
  pathname: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {},
): NextRequest {
  const reqInit: RequestInit = {
    method: init.method ?? 'GET',
    headers: init.headers ?? {},
  };
  if (init.body !== undefined) {
    reqInit.body = init.body;
  }
  // @ts-expect-error - NextRequest espera un RequestInit estricto.
  return new NextRequest(`http://localhost:3001${pathname}`, reqInit);
}

function upstreamFactory() {
  return () =>
    new Response(JSON.stringify({ success: true, data: null, message: 'ok' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
}

function validCookie(jwtModule: {
  signSession: (claims: { sub: string; email: string; role: string }) => string;
}): string {
  const token = jwtModule.signSession({ sub: 'uid-1', email: 'admin@test.local', role: 'admin' });
  return `__session=${token}`;
}

const delegableRoutes = ROUTES.filter((route) => route.internalPath !== null);

describe('MT1.1 — delegateToBackend con rutas internalPath', () => {
  test.each(delegableRoutes)(
    'delega $path al backend con X-Internal-Key y sin reenviar cookie/authorization',
    async (route: (typeof ROUTES)[number]) => {
      const { bffRoute, delegateToBackend, jwt } = await load();
      const fetchMock = vi.fn().mockImplementation(upstreamFactory());
      vi.stubGlobal('fetch', fetchMock);

      const handler = bffRoute((req, ctx) => delegateToBackend(req, ctx));
      const cookieValue = validCookie(jwt);

      await handler(
        request(route.path, {
          method: route.method,
          headers: {
            cookie: cookieValue,
            authorization: 'Bearer forged-id-token',
            'x-user-id': 'attacker',
          },
        }),
        {},
      );

      const call = fetchMock.mock.calls[0];
      expect(call).toBeDefined();
      expect(String(call?.[0])).toContain((route.internalPath ?? '').replace('{idOrSlug}', ''));

      const headers = new Headers(call?.[1]?.headers);
      expect(headers.get('x-internal-key')).toBe(INTERNAL_KEY);
      expect(headers.get('cookie')).toBeNull();
      expect(headers.get('authorization')).toBeNull();
    },
  );
});

describe('MT1.1 — Guard de sesión (401 sin llamar al backend)', () => {
  it(`rechaza las rutas session con 401 sin llamar al backend (AC1.3.1)`, async () => {
    const { bffRoute, delegateToBackend } = await load();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const sessionRoutes = ROUTES.filter((route) => route.auth === 'session');

    for (const route of sessionRoutes) {
      const handler = bffRoute((req, ctx) => delegateToBackend(req, ctx));
      const response = await handler(request(route.path, { method: route.method }), {});

      expect(response.status).toBe(401);
      const body = await response.json();
      expect(body.success).toBe(false);
      expect(body.data.code).toBe('UNAUTHORIZED');
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('MT1.1 — Política internal (AC1.3.6)', () => {
  it(`exige X-Internal-Key en rutas internal`, async () => {
    const { bffRoute } = await load();

    const internalRoutes = ROUTES.filter((route) => route.auth === 'internal');

    for (const route of internalRoutes) {
      const handler = bffRoute(async (_req, _ctx) => {
        return new NextResponse(JSON.stringify({ ok: true }), { status: 200 });
      });

      // Sin X-Internal-Key → 401
      const response = await handler(request(route.path, { method: route.method }), {});
      expect(response.status).toBe(401);
      const body = await response.json();
      expect(body.success).toBe(false);
      expect(body.data.code).toBe('UNAUTHORIZED');

      // Con X-Internal-Key válida → ejecuta handler (200)
      const responseOk = await handler(
        request(route.path, {
          method: route.method,
          headers: { 'x-internal-key': INTERNAL_KEY },
        }),
        {},
      );
      expect(responseOk.status).toBe(200);

      // Clave de otra longitud o con un carácter distinto → 401 (comparación en tiempo constante)
      for (const clave of ['corta', `${INTERNAL_KEY.slice(0, -1)}?`, `${INTERNAL_KEY}x`]) {
        const rechazada = await handler(
          request(route.path, { method: route.method, headers: { 'x-internal-key': clave } }),
          {},
        );
        expect(rechazada.status).toBe(401);
      }
    }
  });
});

describe('Excepción no prevista en un handler', () => {
  it('responde 500 con el sobre estándar, sin el mensaje interno', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { bffRoute } = await load();
    const ruta = ROUTES.find(
      (r) => r.auth === 'public' && r.method === 'GET' && !r.path.includes('{'),
    )!;
    const handler = bffRoute(async () => {
      throw new Error('detalle interno 10.0.0.5');
    });
    const response = await handler(request(ruta.path), {});
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.data.code).toBe('INTERNAL');
    expect(JSON.stringify(body)).not.toContain('10.0.0.5');
    expect(log).toHaveBeenCalled();
  });
});

describe('Backend sin respuesta: error estándar en vez del 500 de Next', () => {
  const ruta = delegableRoutes.find((r) => r.auth === 'public' && r.method === 'GET')!;

  async function llamar(fetchMock: ReturnType<typeof vi.fn>) {
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { bffRoute, delegateToBackend } = await load();
    const handler = bffRoute(async (req, ctx) => delegateToBackend(req, ctx, { idOrSlug: 'x' }));
    const ruta_ = ruta.path.replace(/\{(\w+)\}/g, 'x');
    return handler(request(ruta_, { method: 'GET' }), {});
  }

  it('responde 502 con el sobre estándar si el backend no contesta', async () => {
    const response = await llamar(vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.data.code).toBe('INTERNAL');
    expect(body.data.requestId).toEqual(expect.any(String));
    expect(body.message).not.toContain('fetch failed');
  });

  it('responde 504 si se agota el tiempo', async () => {
    const agotado = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    const response = await llamar(vi.fn().mockRejectedValue(agotado));
    expect(response.status).toBe(504);
    expect((await response.json()).data.code).toBe('INTERNAL');
  });

  it('pasa una señal de tiempo máximo al fetch', async () => {
    const fetchMock = vi.fn(upstreamFactory());
    await llamar(fetchMock);
    expect(fetchMock.mock.calls[0]![1]!.signal).toBeInstanceOf(AbortSignal);
  });
});

describe('X-Client-IP — IP del solicitante hacia el backend', () => {
  async function delegate(headers: Record<string, string>): Promise<Headers> {
    const { bffRoute, delegateToBackend } = await load();
    const fetchMock = vi.fn().mockImplementation(upstreamFactory());
    vi.stubGlobal('fetch', fetchMock);
    const route = delegableRoutes.find((r) => r.auth === 'public' && r.method === 'GET');
    expect(route).toBeDefined();

    const handler = bffRoute((req, ctx) => delegateToBackend(req, ctx));
    await handler(request(route?.path ?? '', { method: 'GET', headers }), {});

    return new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
  }

  it('toma la IP real (antes de los dos saltos de Google) aunque el cliente falsifique el prefijo', async () => {
    const h = await delegate({
      'x-forwarded-for': '1.2.3.4, 203.0.113.7, 35.219.200.5, 192.178.13.9',
    });
    expect(h.get('x-client-ip')).toBe('203.0.113.7');
  });

  it('usa x-real-ip cuando no hay x-forwarded-for', async () => {
    const h = await delegate({ 'x-real-ip': '198.51.100.4' });
    expect(h.get('x-client-ip')).toBe('198.51.100.4');
  });

  it('x-forwarded-for tiene prioridad sobre x-real-ip', async () => {
    const h = await delegate({ 'x-forwarded-for': '203.0.113.7', 'x-real-ip': '198.51.100.4' });
    expect(h.get('x-client-ip')).toBe('203.0.113.7');
  });

  it('un x-forwarded-for vacío cae a x-real-ip', async () => {
    const h = await delegate({ 'x-forwarded-for': '  ', 'x-real-ip': '198.51.100.4' });
    expect(h.get('x-client-ip')).toBe('198.51.100.4');
  });

  it('sin cabeceras de proxy no envía X-Client-IP', async () => {
    const h = await delegate({});
    expect(h.get('x-client-ip')).toBeNull();
  });

  it('no reenvía un X-Client-IP falsificado por el cliente', async () => {
    const h = await delegate({ 'x-client-ip': '6.6.6.6' });
    expect(h.get('x-client-ip')).toBeNull();
  });
});

describe('Consulta (query string) hacia el backend', () => {
  async function upstreamUrl(pathWithQuery: string): Promise<string> {
    const { bffRoute, delegateToBackend } = await load();
    const fetchMock = vi.fn().mockImplementation(upstreamFactory());
    vi.stubGlobal('fetch', fetchMock);
    const handler = bffRoute((req, ctx) => delegateToBackend(req, ctx));
    await handler(request(pathWithQuery, { method: 'GET' }), {});
    return String(fetchMock.mock.calls[0]?.[0]);
  }

  it('reenvía la query del listado público al backend', async () => {
    const url = await upstreamUrl('/api/properties?operacion=VENTA&destacada=true&limit=12');
    expect(new URL(url).pathname.endsWith('/api/v1/properties')).toBe(true);
    expect(new URL(url).search).toBe('?operacion=VENTA&destacada=true&limit=12');
  });

  it('sin query no añade un signo de interrogación', async () => {
    const url = await upstreamUrl('/api/properties');
    expect(url.includes('?')).toBe(false);
  });
});
