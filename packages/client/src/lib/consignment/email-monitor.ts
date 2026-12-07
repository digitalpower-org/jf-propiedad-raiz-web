// Nota de monitoreo de US3.2: tras enviar una consignación, el formulario consulta las
// notificaciones de Resend del correo a Juan Fernando. El backend las devuelve sin clasificar; la
// regla de decisión vive aquí (funciones puras, con el reloj y la espera inyectados para probarlas).

/** Cada cuánto se consulta y cuánto se espera como máximo a que llegue la entrega. */
export const INTERVALO_CONSULTA_MS = 5_000;
export const ESPERA_MAXIMA_MS = 60_000;

export const EMAIL_NOTIFICATIONS_ENDPOINT = '/api/consignments/email-notifications';

/** Resend confirma que el correo llegó al buzón. */
const EVENTOS_ENTREGA: readonly string[] = ['email.delivered'];
/** Resend confirma que el correo no llegará. */
const EVENTOS_FALLO: readonly string[] = [
  'email.bounced',
  'email.complained',
  'email.failed',
  'email.suppressed',
];

export type EstadoCorreo = 'entregado' | 'fallo' | 'esperando';

/** El fallo pesa más que la entrega: si llegaron ambos, hay algo que avisar. */
export function clasificarNotificaciones(
  notificaciones: readonly { readonly eventType: string }[],
): EstadoCorreo {
  const tipos = notificaciones.map((n) => n.eventType);
  if (tipos.some((tipo) => EVENTOS_FALLO.includes(tipo))) return 'fallo';
  if (tipos.some((tipo) => EVENTOS_ENTREGA.includes(tipo))) return 'entregado';
  return 'esperando';
}

/**
 * Consulta una vez. Un error de red, un 429 o una respuesta inesperada cuentan como «esperando»:
 * el aviso solo sale por un fallo confirmado o por agotar la espera.
 */
export async function consultarEstadoCorreo(
  requestId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<EstadoCorreo> {
  try {
    const url = `${EMAIL_NOTIFICATIONS_ENDPOINT}?requestId=${encodeURIComponent(requestId)}`;
    const response = await fetchImpl(url);
    if (!response.ok) return 'esperando';
    const body: unknown = await response.json();
    const notificaciones = (body as { data?: { notifications?: unknown } } | null)?.data
      ?.notifications;
    if (!Array.isArray(notificaciones)) return 'esperando';
    return clasificarNotificaciones(
      notificaciones.filter(
        (n): n is { eventType: string } =>
          typeof n === 'object' && n !== null && typeof n.eventType === 'string',
      ),
    );
  } catch {
    return 'esperando';
  }
}

export interface OpcionesVigilancia {
  readonly fetchImpl?: typeof fetch;
  readonly esperar?: (ms: number) => Promise<void>;
  readonly ahora?: () => number;
  /** Al abortar (p. ej. el formulario se desmonta) se deja de consultar y no hay resultado. */
  readonly signal?: AbortSignal;
}

const esperarReal = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Consulta cada `INTERVALO_CONSULTA_MS` hasta saber el resultado. `entregado`: no hay nada que
 * avisar. `retraso`: Resend confirmó un fallo o pasaron `ESPERA_MAXIMA_MS` sin entrega. `null`:
 * se abortó antes de saberlo.
 */
export async function vigilarCorreo(
  requestId: string,
  opciones: OpcionesVigilancia = {},
): Promise<'entregado' | 'retraso' | null> {
  const { fetchImpl = fetch, esperar = esperarReal, ahora = Date.now, signal } = opciones;
  const inicio = ahora();
  while (!signal?.aborted) {
    await esperar(INTERVALO_CONSULTA_MS);
    if (signal?.aborted) return null;
    const estado = await consultarEstadoCorreo(requestId, fetchImpl);
    if (signal?.aborted) return null;
    if (estado === 'entregado') return 'entregado';
    if (estado === 'fallo') return 'retraso';
    if (ahora() - inicio >= ESPERA_MAXIMA_MS) return 'retraso';
  }
  return null;
}
