// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formularioVacio } from './admin-inmueble-form';
import { borrarBorrador, claveBorrador, guardarBorrador, leerBorrador } from './borrador-inmueble';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('borrador local del editor (AC7.5.5)', () => {
  it('guarda y lee lo no guardado con la versión sobre la que se editó', () => {
    const valores = { ...formularioVacio(), precio: '350000000' };
    guardarBorrador(claveBorrador('p1'), valores, '2026-12-01T00:00:00.000Z', new Date(0));

    expect(leerBorrador(claveBorrador('p1'), formularioVacio())).toEqual({
      valores,
      guardadoEn: '1970-01-01T00:00:00.000Z',
      baseUpdatedAt: '2026-12-01T00:00:00.000Z',
    });
    expect(leerBorrador(claveBorrador('p2'), formularioVacio())).toBeNull();
  });

  it('el inmueble nuevo tiene su propia clave y se borra al guardar', () => {
    guardarBorrador(claveBorrador(), formularioVacio(), '');
    expect(claveBorrador()).toBe('jf:borrador-inmueble:nuevo');
    borrarBorrador(claveBorrador());
    expect(leerBorrador(claveBorrador(), formularioVacio())).toBeNull();
  });

  it('ignora un borrador dañado o de otra versión del formulario', () => {
    localStorage.setItem(claveBorrador('p1'), '{no es json');
    expect(leerBorrador(claveBorrador('p1'), formularioVacio())).toBeNull();
    localStorage.setItem(
      claveBorrador('p1'),
      JSON.stringify({ valores: { titulo: 'x' }, guardadoEn: 'a', baseUpdatedAt: '' }),
    );
    expect(leerBorrador(claveBorrador('p1'), formularioVacio())).toBeNull();
  });

  it('si el navegador no deja guardar, el editor sigue sin error', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => guardarBorrador(claveBorrador('p1'), formularioVacio(), '')).not.toThrow();
  });
});
