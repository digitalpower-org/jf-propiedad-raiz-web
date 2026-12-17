import { afterEach, describe, expect, it, vi } from 'vitest';
import { derivadoHasta, srcsetMedia, urlMedia } from './media-url';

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

  it('admite una base relativa para servirse por el proxy del mismo origen', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', '/jf-media');
    expect(urlMedia('abc-640.webp')).toBe('/jf-media/derivados/foto/abc-640.webp');
  });
});

// AC7.3.1: toda imagen pública declara `srcset` con los derivados 320, 640, 1280 y 2048.
const derivados = [
  { clave: 'f-320.webp', ancho: 320, alto: 240 },
  { clave: 'f-640.webp', ancho: 640, alto: 480 },
  { clave: 'f-1280.webp', ancho: 1280, alto: 960 },
  { clave: 'f-2048.webp', ancho: 2048, alto: 1536 },
];

describe('srcsetMedia', () => {
  it('lista cada derivado con su ancho, de menor a mayor', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://media.test');
    expect(srcsetMedia([derivados[2]!, derivados[0]!, derivados[3]!, derivados[1]!])).toBe(
      'https://media.test/derivados/foto/f-320.webp 320w, ' +
        'https://media.test/derivados/foto/f-640.webp 640w, ' +
        'https://media.test/derivados/foto/f-1280.webp 1280w, ' +
        'https://media.test/derivados/foto/f-2048.webp 2048w',
    );
  });

  it('devuelve cadena vacía sin derivados', () => {
    expect(srcsetMedia([])).toBe('');
  });
});

describe('derivadoHasta', () => {
  it('elige el derivado más grande que no pasa del ancho pedido', () => {
    expect(derivadoHasta(derivados, 1280)?.clave).toBe('f-1280.webp');
    expect(derivadoHasta(derivados, 1000)?.clave).toBe('f-640.webp');
  });

  it('sin ninguno por debajo, cae al más pequeño', () => {
    expect(derivadoHasta(derivados, 100)?.clave).toBe('f-320.webp');
  });

  it('no depende del orden del arreglo', () => {
    expect(derivadoHasta([...derivados].reverse(), 2048)?.clave).toBe('f-2048.webp');
  });

  it('sin derivados devuelve undefined', () => {
    expect(derivadoHasta([], 640)).toBeUndefined();
  });
});
