import { describe, expect, it } from 'vitest';
import type { ContenidoLegal } from './textos-legales';
import {
  aCuerpoAliados,
  aCuerpoLegal,
  desdeLegal,
  normalizarEnlace,
  validarAliados,
  validarLegal,
} from './admin-paginas';
import { dimensionesLogo } from './admin-fotos';

const TEXTO: ContenidoLegal = {
  introduccion: { es: 'Intro', en: 'Intro EN' },
  secciones: [
    { id: 'uso', titulo: { es: '1. Uso', en: '1. Use' }, cuerpo: { es: 'Uno', en: 'One' } },
    { id: 'aviso', titulo: { es: '' }, cuerpo: { es: 'Dos', en: 'Two' } },
  ],
  borrador: true,
  updatedAt: null,
};

describe('textos legales', () => {
  it('reenvía el inglés solo de lo que no cambió', () => {
    const v = desdeLegal(TEXTO);
    const cuerpo = aCuerpoLegal(
      {
        ...v,
        borrador: false,
        secciones: [v.secciones[1]!, { ...v.secciones[0]!, cuerpo: 'Otro' }],
      },
      TEXTO,
    );
    expect(cuerpo).toEqual({
      introduccion: { es: 'Intro', en: 'Intro EN' },
      secciones: [
        { id: 'aviso', titulo: { es: '' }, cuerpo: { es: 'Dos', en: 'Two' } },
        { id: 'uso', titulo: { es: '1. Uso', en: '1. Use' }, cuerpo: { es: 'Otro' } },
      ],
      borrador: false,
      updatedAt: null,
    });
  });

  it('un punto puede ir sin título, pero no sin texto', () => {
    const v = desdeLegal(TEXTO);
    expect(validarLegal(v)).toEqual({});
    expect(
      Object.keys(validarLegal({ ...v, secciones: [{ id: 'x', titulo: 'X', cuerpo: ' ' }] })),
    ).toEqual(['secciones.0.cuerpo']);
  });
});

describe('empresas aliadas', () => {
  it.each([
    ['www.empresa.com', 'https://www.empresa.com/'],
    [' http://empresa.co/ruta ', 'http://empresa.co/ruta'],
    ['javascript:alert(1)', null],
    ['empresa', null],
    ['mi empresa.com', null],
  ])('enlace «%s»', (texto, esperado) => {
    expect(normalizarEnlace(texto)).toBe(esperado);
  });

  it('valida y prepara el envío', () => {
    const empresas = [
      { id: 'a', nombre: ' Uno ', enlace: 'uno.co' },
      { id: 'b', nombre: '', enlace: 'mal' },
    ];
    expect(Object.keys(validarAliados({ empresas }))).toEqual([
      'empresas.1.nombre',
      'empresas.1.enlace',
    ]);
    expect(
      aCuerpoAliados({ empresas: [empresas[0]!, { ...empresas[1]!, enlace: '' }] }, null),
    ).toEqual({
      empresas: [
        { id: 'a', nombre: 'Uno', enlace: 'https://uno.co/' },
        { id: 'b', nombre: '' },
      ],
      updatedAt: null,
    });
  });

  it('un logo pequeño llega al mínimo del backend y uno grande se reduce', () => {
    expect(dimensionesLogo(200, 50)).toEqual({ ancho: 800, alto: 200 });
    expect(dimensionesLogo(1000, 400)).toEqual({ ancho: 1000, alto: 400 });
    expect(dimensionesLogo(600, 2400)).toEqual({ ancho: 300, alto: 1200 });
  });
});
