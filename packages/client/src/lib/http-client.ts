import { ApiError, type DetalleError } from './api-error';
/**
 * Cliente HTTP centralizado para el cliente (BFF /api/*).
 * No importa firebase/auth directamente — sesion por cookie __session (D32).
 * Maneja errores con ApiError (TASKS.md AC0.1.1-AC0.1.11).
 */

export type ApiResponse<T = unknown> =
  | { success: true; data: T; message?: string }
  | {
      success: false;
      data: { code: string; details?: readonly DetalleError[]; requestId?: string };
      message: string;
    };

/**
 * AC7.4.10: una petición al servidor propio que tarda más de 15 s termina con `TIMEOUT` y la
 * pantalla ofrece «Reintentar». Las escrituras esperan hasta 30 s porque pueden incluir la
 * traducción (hasta 10 s, AC0.5.5) y el arranque en frío de Functions: cortarlas antes llevaría a
 * guardar dos veces o a un conflicto (409) sin necesidad.
 */
export const TIEMPO_LECTURA_MS = 15_000;
export const TIEMPO_ESCRITURA_MS = 30_000;

export interface OpcionesHttp extends RequestInit {
  /** Tiempo máximo de espera; por omisión, según el método. */
  readonly timeoutMs?: number;
}

function tiempoMaximo(options?: OpcionesHttp): number {
  if (options?.timeoutMs !== undefined) return options.timeoutMs;
  const metodo = (options?.method ?? 'GET').toUpperCase();
  return metodo === 'GET' || metodo === 'HEAD' ? TIEMPO_LECTURA_MS : TIEMPO_ESCRITURA_MS;
}

export async function httpClient<T = unknown>(
  url: string,
  options?: OpcionesHttp,
): Promise<ApiResponse<T>> {
  const control = new AbortController();
  let agotado = false;
  const reloj = setTimeout(() => {
    agotado = true;
    control.abort();
  }, tiempoMaximo(options));
  const externa = options?.signal;
  if (externa?.aborted) control.abort();
  else externa?.addEventListener('abort', () => control.abort(), { once: true });

  try {
    const res = await fetch(url, {
      ...options,
      signal: control.signal,
      credentials: 'same-origin',
    });

    if (!res.ok && res.status === 401) {
      // AC1.5.4 / AC5.4.7: redirigir al login ante 401 sin exponer error técnico
      if (typeof window !== 'undefined') {
        const locale = window.location.pathname.split('/')[1] || 'es';
        window.location.replace(`/${locale}/admin/login`);
      }
      throw new ApiError({ code: 'UNAUTHORIZED', message: 'Sesión expida', status: 401 });
    }

    const data = await res.json().catch(() => ({}));

    if (!data.success) {
      throw new ApiError({
        code: data.data?.code ?? 'INTERNAL',
        message: data.message ?? 'Error desconocido',
        // El BFF puede enviar otra forma; solo una lista sirve para nombrar campos.
        details: Array.isArray(data.data?.details) ? data.data.details : undefined,
        requestId: data.data?.requestId,
        status: res.status,
      });
    }

    return data as ApiResponse<T>;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (agotado) {
      throw new ApiError({ code: 'TIMEOUT', message: 'La solicitud tardó demasiado', status: 0 });
    }
    throw new ApiError({ code: 'INTERNAL', message: 'Error de red o carga', status: 0 });
  } finally {
    clearTimeout(reloj);
  }
}
