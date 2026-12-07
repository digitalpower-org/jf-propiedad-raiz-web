import { describe, expect, it } from 'vitest';
import { puedeSerDatosMoviles } from './datos-moviles';

describe('puedeSerDatosMoviles', () => {
  it.each([
    ['celular informado', { conexion: { type: 'cellular' }, pantallaTactil: true }, true],
    ['ahorro de datos', { conexion: { saveData: true }, pantallaTactil: false }, true],
    ['wifi informado en el celular', { conexion: { type: 'wifi' }, pantallaTactil: true }, false],
    ['cable', { conexion: { type: 'ethernet' }, pantallaTactil: false }, false],
    ['iPhone (sin la API): se pregunta', { pantallaTactil: true }, true],
    ['computador sin la API', { pantallaTactil: false }, false],
    [
      'tipo desconocido en el celular',
      { conexion: { type: 'unknown' }, pantallaTactil: true },
      true,
    ],
  ] as const)('%s', (_caso, entorno, esperado) => {
    expect(puedeSerDatosMoviles(entorno)).toBe(esperado);
  });
});
