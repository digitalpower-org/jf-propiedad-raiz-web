import { describe, expect, it } from 'vitest';
import { enmascararIp, formaXff } from './diagnostico-xff';

describe('diagnóstico temporal de X-Forwarded-For', () => {
  it('enmascara el último bloque de IPv4 e IPv6 y no deja pasar otra cosa', () => {
    expect(enmascararIp(' 181.52.10.77 ')).toBe('181.52.10.x');
    expect(enmascararIp('2800:e2:4a80:1234:abcd::1')).toBe('2800:e2:4a80:1234:x');
    expect(enmascararIp('<script>')).toBe('?');
  });

  it('registra cuántas entradas trae, en orden, y solo los nombres de las otras cabeceras', () => {
    const headers = new Headers({
      'x-forwarded-for': '203.0.113.7, 181.52.10.77, 34.120.1.2',
      'x-real-ip': '181.52.10.77',
      via: '1.1 google',
      cookie: 'secreta=1',
    });

    expect(formaXff(headers, 'ssr')).toEqual({
      message: 'diagnostico_xff',
      origen: 'ssr',
      total: 3,
      entradas: ['203.0.113.x', '181.52.10.x', '34.120.1.x'],
      xRealIp: '181.52.10.x',
      presentes: ['x-forwarded-for', 'x-real-ip', 'via'],
    });
  });
});
