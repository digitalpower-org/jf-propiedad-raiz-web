/**
 * Tests de `cabecerasLecturaPublica`: las lecturas públicas del servidor llevan la IP del visitante
 * para que el backend limite por visitante y no comparta un cubo `ssr:<ruta>` entre todos.
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const cabecerasDeLaPeticion = vi.hoisted(() => ({ actual: new Headers() }));

vi.mock('next/headers', () => ({ headers: async () => cabecerasDeLaPeticion.actual }));
vi.mock('server-only', () => ({ default: undefined }));

const KEY = 'test-key-with-at-least-32-chars!!!';
const IP = '203.0.113.9';
const BALANCEADOR = '35.191.0.1';

async function cargar() {
  vi.resetModules();
  return import('./cabeceras-lectura');
}

beforeAll(() => {
  process.env.BFF_INTERNAL_KEY = KEY;
  process.env.SESSION_JWT_SECRET = 'test-secret-with-at-least-32-chars!!!';
  process.env.SESSION_JWT_SECRET_PREVIOUS = '';
  process.env.FUNCTIONS_BASE_URL = 'http://127.0.0.1:5001/jf-propiedad-raiz/us-central1';
});

beforeEach(() => {
  cabecerasDeLaPeticion.actual = new Headers();
});

describe('cabecerasLecturaPublica', () => {
  it('reenvía la IP del visitante que agrega el balanceador', async () => {
    cabecerasDeLaPeticion.actual = new Headers({ 'x-forwarded-for': `${IP}, ${BALANCEADOR}` });
    const { cabecerasLecturaPublica } = await cargar();

    expect(await cabecerasLecturaPublica()).toEqual({
      'X-Internal-Key': KEY,
      Accept: 'application/json',
      'X-Client-IP': IP,
    });
  });

  it('nunca reenvía un X-Client-IP que mande el navegador', async () => {
    cabecerasDeLaPeticion.actual = new Headers({ 'x-client-ip': '198.51.100.1' });
    const { cabecerasLecturaPublica } = await cargar();

    expect(await cabecerasLecturaPublica()).not.toHaveProperty('X-Client-IP');
  });

  it('control: sin cabeceras de proxy manda solo la llave interna', async () => {
    const { cabecerasLecturaPublica } = await cargar();

    expect(await cabecerasLecturaPublica()).toEqual({
      'X-Internal-Key': KEY,
      Accept: 'application/json',
    });
  });
});
