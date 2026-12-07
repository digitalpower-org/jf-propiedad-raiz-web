import { describe, expect, it, vi } from 'vitest';
import {
  EMAIL_NOTIFICATIONS_ENDPOINT,
  ESPERA_MAXIMA_MS,
  INTERVALO_CONSULTA_MS,
  clasificarNotificaciones,
  consultarEstadoCorreo,
  vigilarCorreo,
} from './email-monitor';

// Nota de monitoreo de US3.2: la regla de decisión sobre las notificaciones de Resend del correo
// a Juan vive en el cliente. Éxito: email.delivered. Fallo: bounced, complained, failed,
// suppressed. Consulta cada 5 s, espera máxima 60 s.

const ev = (eventType: string) => ({ eventType });
const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const conEventos = (...tipos: string[]) =>
  json(200, { success: true, data: { requestId: 'r1', notifications: tipos.map(ev) } });

describe('clasificarNotificaciones', () => {
  it('sin notificaciones sigue esperando', () => {
    expect(clasificarNotificaciones([])).toBe('esperando');
  });

  it('email.delivered es entrega', () => {
    expect(clasificarNotificaciones([ev('email.sent'), ev('email.delivered')])).toBe('entregado');
  });

  it.each(['email.bounced', 'email.complained', 'email.failed', 'email.suppressed'])(
    '%s es fallo',
    (tipo) => {
      expect(clasificarNotificaciones([ev('email.sent'), ev(tipo)])).toBe('fallo');
    },
  );

  it.each(['email.sent', 'email.delivery_delayed', 'email.opened', 'email.clicked', 'otro'])(
    '%s solo no decide nada: sigue esperando',
    (tipo) => {
      expect(clasificarNotificaciones([ev(tipo)])).toBe('esperando');
    },
  );

  it('si hay entrega y fallo, gana el fallo: hay algo que avisar', () => {
    expect(clasificarNotificaciones([ev('email.delivered'), ev('email.bounced')])).toBe('fallo');
  });
});

describe('consultarEstadoCorreo', () => {
  it('consulta la ruta del BFF con el requestId codificado', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => conEventos('email.delivered'));
    await expect(consultarEstadoCorreo('a b/c', fetchMock)).resolves.toBe('entregado');
    expect(fetchMock).toHaveBeenCalledWith(`${EMAIL_NOTIFICATIONS_ENDPOINT}?requestId=a%20b%2Fc`);
  });

  it.each([
    ['un 429', () => json(429, { success: false })],
    ['un 500', () => json(500, { success: false })],
    ['un cuerpo sin lista', () => json(200, { success: true, data: {} })],
    ['un cuerpo que no es JSON', () => new Response('no', { status: 200 })],
  ])('%s cuenta como «esperando», nunca como fallo', async (_caso, respuesta) => {
    await expect(
      consultarEstadoCorreo(
        'r1',
        vi.fn(async () => respuesta()),
      ),
    ).resolves.toBe('esperando');
  });

  it('un error de red cuenta como «esperando»', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new Error('red');
    });
    await expect(consultarEstadoCorreo('r1', fetchMock)).resolves.toBe('esperando');
  });

  it('ignora notificaciones mal formadas', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      json(200, { data: { notifications: [null, { eventType: 7 }, ev('email.delivered')] } }),
    );
    await expect(consultarEstadoCorreo('r1', fetchMock)).resolves.toBe('entregado');
  });
});

/** Reloj falso: cada espera adelanta el tiempo lo pedido. */
function relojFalso() {
  let t = 0;
  const esperas: number[] = [];
  return {
    esperas,
    ahora: () => t,
    esperar: async (ms: number) => {
      esperas.push(ms);
      t += ms;
    },
  };
}

describe('vigilarCorreo', () => {
  it('consulta cada 5 s y termina en cuanto llega la entrega', async () => {
    const reloj = relojFalso();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(conEventos())
      .mockResolvedValueOnce(conEventos('email.sent'))
      .mockResolvedValueOnce(conEventos('email.sent', 'email.delivered'));
    await expect(vigilarCorreo('r1', { fetchImpl: fetchMock, ...reloj })).resolves.toBe(
      'entregado',
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(reloj.esperas).toEqual([
      INTERVALO_CONSULTA_MS,
      INTERVALO_CONSULTA_MS,
      INTERVALO_CONSULTA_MS,
    ]);
  });

  it('un fallo confirmado avisa enseguida, sin esperar los 60 s', async () => {
    const reloj = relojFalso();
    const fetchMock = vi.fn<typeof fetch>(async () => conEventos('email.bounced'));
    await expect(vigilarCorreo('r1', { fetchImpl: fetchMock, ...reloj })).resolves.toBe('retraso');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sin entrega a los 60 s avisa del retraso, tras 12 consultas', async () => {
    const reloj = relojFalso();
    const fetchMock = vi.fn<typeof fetch>(async () => conEventos('email.delivery_delayed'));
    await expect(vigilarCorreo('r1', { fetchImpl: fetchMock, ...reloj })).resolves.toBe('retraso');
    expect(fetchMock).toHaveBeenCalledTimes(ESPERA_MAXIMA_MS / INTERVALO_CONSULTA_MS);
    expect(reloj.ahora()).toBe(ESPERA_MAXIMA_MS);
  });

  it('si la ruta falla todo el tiempo, también avisa al agotar la espera', async () => {
    const reloj = relojFalso();
    const fetchMock = vi.fn<typeof fetch>(async () => json(429, {}));
    await expect(vigilarCorreo('r1', { fetchImpl: fetchMock, ...reloj })).resolves.toBe('retraso');
  });

  it('al abortar deja de consultar y no da resultado', async () => {
    const reloj = relojFalso();
    const control = new AbortController();
    const fetchMock = vi.fn<typeof fetch>(async () => {
      control.abort();
      return conEventos('email.delivered');
    });
    await expect(
      vigilarCorreo('r1', { fetchImpl: fetchMock, ...reloj, signal: control.signal }),
    ).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('abortado antes de empezar no consulta', async () => {
    const control = new AbortController();
    control.abort();
    const fetchMock = vi.fn<typeof fetch>();
    await expect(
      vigilarCorreo('r1', { fetchImpl: fetchMock, ...relojFalso(), signal: control.signal }),
    ).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
