import { expect, it } from 'vitest';
import { clavesDeMedia, ManifiestoMediaInvalido } from './media-claves';

it('agrupa todos los tamaños de cada elemento bajo el recurso que les corresponde', () => {
  const imagen = (...claves: string[]) => ({
    derivados: claves.map((clave) => ({ clave, ancho: 640, alto: 480 })),
  });
  expect(
    clavesDeMedia({ fotos: [imagen('a', 'b'), imagen('c')], panoramas: [imagen('a', 'd')] }),
  ).toEqual({
    foto: ['a', 'b', 'c'],
    panorama: ['a', 'd'],
  });
  expect(clavesDeMedia({})).toEqual({ foto: [], panorama: [] });
});

it.each(
  [
    null,
    {},
    [null],
    [{}],
    [{ derivados: null }],
    [{ derivados: [] }],
    ...[
      undefined,
      null,
      1,
      '',
      ' ',
      'a/b.webp',
      'a\\b.webp',
      'f.webp\n',
      'a b.webp',
      'a%20b.webp',
      '.',
      '..',
      '.webp',
      '.hidden.webp',
      'a?b',
      'a#b',
      'á.webp',
    ].map((clave) => [{ derivados: [{ clave }] }]),
  ].map((panoramas) => ({ panoramas })),
)('no certifica la foto si el panorama persistido es inválido: $panoramas', ({ panoramas }) => {
  const fotos = [{ derivados: [{ clave: 'abc-123-full.webp' }] }];
  expect(() => clavesDeMedia({ fotos, panoramas })).toThrow(ManifiestoMediaInvalido);
});
