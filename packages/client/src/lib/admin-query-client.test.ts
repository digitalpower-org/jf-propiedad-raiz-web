import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api-error';
import {
  FRESCURA_MS,
  clienteAdmin,
  debeReintentar,
  invalidarPanel,
  reiniciarClienteAdmin,
} from './admin-query-client';
import { esTiempoAgotado, mensajeCarga } from './mensajes-panel';

const error = (status: number, code = 'X') => new ApiError({ code, message: 'm', status });

describe('debeReintentar (AC5.4.9)', () => {
  it('reintenta red y 5xx hasta 3 veces', () => {
    expect(debeReintentar(0, error(0, 'INTERNAL'))).toBe(true);
    expect(debeReintentar(2, error(503))).toBe(true);
    expect(debeReintentar(3, error(503))).toBe(false);
    expect(debeReintentar(0, new TypeError('red'))).toBe(true);
  });

  it('AC7.4.10 | un tiempo agotado no se reintenta solo: se avisa a los 15 s', () => {
    expect(debeReintentar(0, error(0, 'TIMEOUT'))).toBe(false);
  });

  it('un 4xx no se reintenta', () => {
    expect(debeReintentar(0, error(404))).toBe(false);
    expect(debeReintentar(0, error(422))).toBe(false);
  });
});

describe('cliente del panel (AC7.4.6)', () => {
  it('datos frescos 60 s, sin recargar al volver a la pestaña y escrituras sin reintento', () => {
    reiniciarClienteAdmin();
    const opciones = clienteAdmin().getDefaultOptions();
    expect(FRESCURA_MS).toBeGreaterThanOrEqual(60_000);
    expect(opciones.queries?.staleTime).toBe(FRESCURA_MS);
    expect(opciones.queries?.refetchOnWindowFocus).toBe(false);
    expect(opciones.mutations?.retry).toBe(false);
  });

  it('es uno solo: el listado y el editor comparten la caché', () => {
    reiniciarClienteAdmin();
    expect(clienteAdmin()).toBe(clienteAdmin());
  });

  it('mientras los datos están frescos no se repite la petición', async () => {
    reiniciarClienteAdmin();
    const pedir = vi.fn(async () => ['a']);
    await clienteAdmin().fetchQuery({ queryKey: ['admin', 'inmuebles'], queryFn: pedir });
    await clienteAdmin().fetchQuery({ queryKey: ['admin', 'inmuebles'], queryFn: pedir });
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('invalidarPanel vuelve a pedir lo del panel y no toca otras consultas', async () => {
    reiniciarClienteAdmin();
    const c = clienteAdmin();
    const pedidas: string[] = [];
    for (const queryKey of [['admin', 'inmuebles'], ['admin', 'inmueble', 'p1'], ['catalogo']]) {
      await c.fetchQuery({ queryKey, queryFn: async () => pedidas.push(queryKey.join('/')) });
    }
    pedidas.length = 0;
    // Sin pantallas montadas todo es inactivo: con `soloInactivas` también se vuelve a pedir.
    await invalidarPanel({ soloInactivas: true });
    expect(pedidas.sort()).toEqual(['admin/inmueble/p1', 'admin/inmuebles']);
  });
});

describe('mensajes del panel (AC7.4.10)', () => {
  it('un tiempo agotado se explica en español y pide reintentar; otro error usa el habitual', () => {
    expect(esTiempoAgotado(error(0, 'TIMEOUT'))).toBe(true);
    expect(mensajeCarga(error(0, 'TIMEOUT'), 'No se pudo cargar.')).toMatch(
      /más de 15 segundos.*«Reintentar»/,
    );
    expect(mensajeCarga(error(500), 'No se pudo cargar.')).toBe('No se pudo cargar.');
  });
});
