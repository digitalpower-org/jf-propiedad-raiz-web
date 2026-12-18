/**
 * BFF — envoltorio único de los route handlers (D32, US1.3).
 *
 * `bffRoute()` aplica la política del catálogo `routes.ts` antes de la lógica
 * del handler: `public` no lee la cookie, `session` exige una cookie `__session`
 * verificada y `internal` exige `X-Internal-Key`. La identidad reenviada se
 * construye solo desde el JWT verificado (AC1.3.2, AC1.3.5): nunca se copian
 * `X-User-*`, `cookie` ni `authorization` de la petición entrante.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import type { ErrorCode } from '@jf/shared-types';

import { backendUrl } from '@/server/backend-url';
import { env } from '@/server/config/server-config';
import { matchRoute } from '@/server/match-route';
import type { BffRoute } from '@/server/routes';
import { extractSessionFromCookie, type SessionClaims } from '@/server/session/jwt';
import { registrarFormaXff } from '@/server/diagnostico-xff';

export interface BffContext {
  readonly route: BffRoute;
  readonly internalKey: string;
  readonly claims: SessionClaims | null;
}

/**
 * Tiempo máximo de espera al backend: el mismo `timeoutSeconds` de Functions (120 s), para no
 * cortar una operación que el backend sigue haciendo (borrado con archivo en R2, confirmación de
 * subidas). El navegador corta antes por su cuenta (AC7.4.10).
 */
export const BACKEND_TIMEOUT_MS = 120_000;

/** Compara en tiempo constante; los hash igualan las longitudes para no revelar la de la clave. */
function claveValida(recibida: string | null): boolean {
  if (!recibida) return false;
  const a = createHash('sha256').update(recibida).digest();
  const b = createHash('sha256').update(env.BFF_INTERNAL_KEY).digest();
  return timingSafeEqual(a, b);
}

export function envelope<T>(data: T, status = 200, message = 'OK'): NextResponse {
  return NextResponse.json({ success: true, data, message }, { status });
}

export function errorEnvelope(
  code: ErrorCode,
  message: string,
  status: number,
  details: readonly string[] = [],
  headers?: Record<string, string>,
): NextResponse {
  const requestId = crypto.randomUUID();
  console.warn(`[BFF_ERROR] ${status} ${code} requestId=${requestId}`);

  const init: ResponseInit = { status };
  if (headers) init.headers = headers;

  return NextResponse.json({ success: false, data: { code, details, requestId }, message }, init);
}

export function bffRoute<Ctx = unknown>(
  handler: (request: NextRequest, ctx: BffContext, routeCtx: Ctx) => Promise<NextResponse>,
): (request: NextRequest, routeCtx: Ctx) => Promise<NextResponse> {
  return async (request, routeCtx) => {
    const match = matchRoute(request.method, request.nextUrl.pathname);

    if (match.kind === 'not-found') {
      return errorEnvelope('NOT_FOUND', 'La ruta solicitada no existe.', 404);
    }

    if (match.kind === 'method-not-allowed') {
      return errorEnvelope(
        'METHOD_NOT_ALLOWED',
        'El método no está permitido en esta ruta.',
        405,
        [],
        { Allow: match.allow.join(', ') },
      );
    }

    let claims: SessionClaims | null = null;

    if (match.route.auth === 'session') {
      claims = await extractSessionFromCookie(request);
      if (!claims) {
        return errorEnvelope('UNAUTHORIZED', 'Sesión inválida o ausente.', 401);
      }
    }

    if (match.route.auth === 'internal') {
      if (!claveValida(request.headers.get('x-internal-key'))) {
        return errorEnvelope('UNAUTHORIZED', 'Clave interna inválida o ausente.', 401);
      }
    }

    // Una excepción no prevista nunca llega a Next (que respondería su 500 en texto plano): sale
    // con el sobre estándar y requestId; el detalle solo va al log del servidor (AC0.1.1).
    let response: NextResponse;
    try {
      response = await handler(
        request,
        { route: match.route, internalKey: env.BFF_INTERNAL_KEY, claims },
        routeCtx,
      );
    } catch (error) {
      console.error(`[BFF_UNCAUGHT] ${request.method} ${request.nextUrl.pathname}`, error);
      return errorEnvelope('INTERNAL', 'Ocurrió un error inesperado.', 500);
    }

    if (match.route.auth === 'session') {
      response.headers.set('Cache-Control', 'no-store');
    }

    return response;
  };
}

export async function delegateToBackend(
  request: NextRequest,
  ctx: BffContext,
  params: Readonly<Record<string, string>> = {},
): Promise<NextResponse> {
  const internalPath = ctx.route.internalPath;
  if (!internalPath) {
    return errorEnvelope('NOT_FOUND', 'La ruta se resuelve en el BFF.', 404);
  }

  const path = internalPath.replace(/\{(\w+)\}/g, (_segment, name: string) =>
    encodeURIComponent(params[name] ?? ''),
  );
  // El listado público filtra por query (operacion, destacada, limit...): hay que reenviarla.
  const query = request.method === 'GET' || request.method === 'HEAD' ? request.nextUrl.search : '';
  const url = `${backendUrl(path)}${query}`;

  const headers = new Headers({ 'X-Internal-Key': ctx.internalKey });
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);

  registrarFormaXff(request.headers, 'bff');
  // X-Client-IP: IP del solicitante, para que el backend limite abusos (p. ej. consignación).
  // Sale de las cabeceras del proxy; un X-Client-IP enviado por el cliente nunca se reenvía.
  // GCLB añade `CLIENT_IP,LOAD_BALANCER_IP` al final de x-forwarded-for; los valores
  // anteriores vienen del cliente y no están verificados. La IP real es el penúltimo.
  const valoresXff = request.headers
    .get('x-forwarded-for')
    ?.split(',')
    .map((valor) => valor.trim())
    .filter(Boolean);

  const clientIp =
    (valoresXff && valoresXff.length >= 2 ? valoresXff.at(-2) : valoresXff?.[0]) ||
    request.headers.get('x-real-ip')?.trim() ||
    undefined;
  if (clientIp) headers.set('X-Client-IP', clientIp);

  if (ctx.claims) {
    headers.set('X-User-Id', ctx.claims.sub);
    headers.set('X-User-Email', ctx.claims.email);
    headers.set('X-User-Role', ctx.claims.role);
  }

  const init: RequestInit = { method: request.method, headers };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = await request.arrayBuffer();
  }

  // Sin respuesta del backend (caído, red o tiempo agotado): error estándar con requestId en vez
  // del 500 genérico de Next, para que el panel muestre un mensaje claro (AC0.1.1, AC5.4.11).
  let upstream: Response;
  let text: string;
  try {
    upstream = await fetch(url, { ...init, signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS) });
    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204 });
    }
    text = await upstream.text();
  } catch (error) {
    const agotado = error instanceof Error && error.name === 'TimeoutError';
    console.error(
      `[BFF_UPSTREAM] ${request.method} ${path} ${agotado ? 'timeout' : 'sin respuesta'}`,
    );
    return agotado
      ? errorEnvelope('INTERNAL', 'El servidor tardó demasiado en responder.', 504)
      : errorEnvelope('INTERNAL', 'No se pudo contactar el servidor.', 502);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return errorEnvelope('INTERNAL', 'Respuesta inválida del backend.', 502);
  }

  const response = NextResponse.json(payload, { status: upstream.status });
  const retryAfter = upstream.headers.get('retry-after');
  if (retryAfter) response.headers.set('Retry-After', retryAfter);
  return response;
}
