import { describe, expect, it } from 'vitest';
import { CACHE_ICONOS, CACHE_INMUTABLE, cabecerasDeCacheEstatica } from './cache-estaticos';

describe('caché de los archivos de public/', () => {
  const reglas = Object.fromEntries(
    cabecerasDeCacheEstatica().map((r) => [r.source, r.headers[0]?.value]),
  );

  it('video e imágenes: un año e immutable (se cambian con otro nombre de archivo)', () => {
    expect(reglas['/videos/:path*']).toBe(CACHE_INMUTABLE);
    expect(reglas['/images/:path*']).toBe(CACHE_INMUTABLE);
    expect(CACHE_INMUTABLE).toContain('max-age=31536000');
    expect(CACHE_INMUTABLE).toContain('immutable');
  });

  it('íconos del manifiesto: una semana, sin immutable', () => {
    expect(reglas['/icons/:path*']).toBe(CACHE_ICONOS);
    expect(CACHE_ICONOS).not.toContain('immutable');
  });

  it('no toca las páginas ni /api', () => {
    expect(Object.keys(reglas).some((s) => s === '/:path*' || s.startsWith('/api'))).toBe(false);
  });
});
