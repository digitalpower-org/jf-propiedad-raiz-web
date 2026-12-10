import { describe, expect, it } from 'vitest';
import { cabecerasDeLaCopia, robotsDeLaCopia, robotsDePagina, sinIndexar } from './indexacion';

describe('interruptor de copia de prueba (NEXT_PUBLIC_NOINDEX)', () => {
  it('se activa con 1 o true; vacío o ausente, no', () => {
    expect(sinIndexar('1')).toBe(true);
    expect(sinIndexar('true')).toBe(true);
    expect(sinIndexar('')).toBe(false);
    expect(sinIndexar('0')).toBe(false);
  });

  it('activo: noindex/nofollow en las páginas y X-Robots-Tag en todas las respuestas', () => {
    expect(robotsDeLaCopia('1')).toEqual({ robots: { index: false, follow: false } });
    expect(cabecerasDeLaCopia('1')).toEqual([
      { source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ]);
  });

  it('inactivo: no cambia nada', () => {
    expect(robotsDeLaCopia('')).toEqual({});
    expect(cabecerasDeLaCopia('')).toEqual([]);
  });
});

describe('robotsDePagina: el interruptor de la copia gana sobre la página', () => {
  it('copia de prueba: noindex/nofollow aunque la página quiera indexarse', () => {
    expect(robotsDePagina(true, '1')).toEqual({ index: false, follow: false });
  });

  it('control: sin interruptor, la página decide', () => {
    expect(robotsDePagina(true, '')).toEqual({ index: true, follow: true });
    expect(robotsDePagina(false, '')).toEqual({ index: false, follow: true });
  });
});
