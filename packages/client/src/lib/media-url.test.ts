import { afterEach, describe, expect, it, vi } from 'vitest';
import { urlMedia } from './media-url';

// El backend guarda cada derivado en `derivados/<recurso>/<clave>` y devuelve solo `<clave>`
// (r2-media-storage.ts). La URL pública sale de NEXT_PUBLIC_MEDIA_BASE_URL (dominio público de R2;
// en local, MinIO con lectura pública).

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('urlMedia', () => {
  it('arma la URL pública de una foto', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://media.jfpropiedadraiz.com');
    expect(urlMedia('abc-640.webp')).toBe(
      'https://media.jfpropiedadraiz.com/derivados/foto/abc-640.webp',
    );
  });

  it('usa la carpeta de panorámicas para el recurso panorama', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'http://127.0.0.1:9000/jf-media');
    expect(urlMedia('p-4096.webp', 'panorama')).toBe(
      'http://127.0.0.1:9000/jf-media/derivados/panorama/p-4096.webp',
    );
  });

  it('tolera barras sobrantes en la base y en la clave', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://media.test/');
    expect(urlMedia('/abc-320.webp')).toBe('https://media.test/derivados/foto/abc-320.webp');
  });

  it('sin base configurada devuelve una ruta relativa al sitio', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', '');
    expect(urlMedia('abc-320.webp')).toBe('/derivados/foto/abc-320.webp');
  });
});
