import { describe, expect, it } from 'vitest';
import {
  condicionesDe,
  filtrarEnNavegador,
  hayFiltrosFrontend,
  leerFiltrosFrontend,
  type TarjetaFiltrable,
} from './catalog-filters';

const t = (id: string, datos: TarjetaFiltrable = {}) => ({ id, ...datos });

const CATALOGO = [
  t('a', { dormitorios: 1, banos: 1, areaConstruida: 45, estrato: 2 }),
  t('b', { dormitorios: 2, banos: 1, areaConstruida: 70, estrato: 3 }),
  t('c', { dormitorios: 3, banos: 2, areaConstruida: 110, estrato: 3 }),
  t('d', { dormitorios: 4, banos: 3, areaConstruida: 180, estrato: 5 }),
  t('sin-datos'),
];

const ids = (filtradas: readonly { id: string }[]) => filtradas.map((tarjeta) => tarjeta.id);

describe('leerFiltrosFrontend', () => {
  it('interpreta los cuatro filtros como números', () => {
    expect(
      leerFiltrosFrontend({ dormitorios: '2', banos: '1', areaMin: '80.5', estrato: '3' }),
    ).toEqual({ dormitorios: 2, banos: 1, areaMin: 80.5, estrato: 3 });
  });

  it('sin valores, todos quedan inactivos', () => {
    expect(hayFiltrosFrontend(leerFiltrosFrontend({}))).toBe(false);
  });

  it.each(['abc', '0', '-2', 'NaN', ''])('un valor inválido («%s») se ignora', (valor) => {
    expect(
      hayFiltrosFrontend(
        leerFiltrosFrontend({ dormitorios: valor, banos: valor, areaMin: valor, estrato: valor }),
      ),
    ).toBe(false);
  });

  it.each(['7', '2.5'])('un estrato fuera de 1-6 o no entero («%s») se ignora', (valor) => {
    expect(leerFiltrosFrontend({ estrato: valor }).estrato).toBeUndefined();
  });

  it('hayFiltrosFrontend detecta uno solo activo', () => {
    expect(hayFiltrosFrontend({ estrato: 3 })).toBe(true);
  });
});

describe('filtrarEnNavegador', () => {
  it('sin filtros activos devuelve todas, incluidas las que no tienen datos', () => {
    expect(ids(filtrarEnNavegador(CATALOGO, {}))).toEqual(['a', 'b', 'c', 'd', 'sin-datos']);
  });

  it('dormitorios es un mínimo', () => {
    expect(ids(filtrarEnNavegador(CATALOGO, { dormitorios: 3 }))).toEqual(['c', 'd']);
  });

  it('baños es un mínimo', () => {
    expect(ids(filtrarEnNavegador(CATALOGO, { banos: 2 }))).toEqual(['c', 'd']);
  });

  it('el área es un mínimo e incluye el valor exacto', () => {
    expect(ids(filtrarEnNavegador(CATALOGO, { areaMin: 110 }))).toEqual(['c', 'd']);
  });

  it('el estrato es exacto, no un mínimo', () => {
    expect(ids(filtrarEnNavegador(CATALOGO, { estrato: 3 }))).toEqual(['b', 'c']);
  });

  it('una tarjeta sin el dato no cumple un filtro activo', () => {
    for (const filtro of [{ dormitorios: 1 }, { banos: 1 }, { areaMin: 1 }, { estrato: 2 }]) {
      expect(ids(filtrarEnNavegador(CATALOGO, filtro))).not.toContain('sin-datos');
    }
  });

  it('los filtros se combinan con «y»', () => {
    expect(ids(filtrarEnNavegador(CATALOGO, { estrato: 3, areaMin: 100 }))).toEqual(['c']);
    expect(ids(filtrarEnNavegador(CATALOGO, { dormitorios: 2, banos: 2 }))).toEqual(['c', 'd']);
  });

  it('sin coincidencias devuelve una lista vacía', () => {
    expect(filtrarEnNavegador(CATALOGO, { dormitorios: 5 })).toEqual([]);
  });

  it('conserva el orden y no modifica la lista original', () => {
    const copia = [...CATALOGO];
    filtrarEnNavegador(CATALOGO, { dormitorios: 2 });
    expect(CATALOGO).toEqual(copia);
  });
});

// AC2.2.1: área de lote, parqueaderos y amenidades también filtran en el navegador.
const CON_LOTE = [
  t('lote-chico', { areaLote: 90, parqueaderos: 1, amenidades: ['PISCINA'] }),
  t('lote-grande', { areaLote: 400, parqueaderos: 3, amenidades: ['PISCINA', 'GIMNASIO'] }),
  t('cancha', { areaLote: 250, parqueaderos: 2, amenidades: ['CANCHA'] }),
  t('sin-datos'),
];

describe('leerFiltrosFrontend | área de lote, parqueaderos y amenidades', () => {
  it('interpreta área de lote y parqueaderos como números y las amenidades como lista', () => {
    expect(
      leerFiltrosFrontend({
        areaLoteMin: '200',
        parqueaderos: '2',
        amenidades: 'GIMNASIO,PISCINA',
      }),
    ).toEqual({
      dormitorios: undefined,
      banos: undefined,
      areaMin: undefined,
      areaLoteMin: 200,
      estrato: undefined,
      parqueaderos: 2,
      amenidades: ['PISCINA', 'GIMNASIO'],
    });
  });

  it.each(['abc', '0', '-1'])('un área de lote o parqueaderos inválido («%s») se ignora', (v) => {
    expect(hayFiltrosFrontend(leerFiltrosFrontend({ areaLoteMin: v, parqueaderos: v }))).toBe(
      false,
    );
  });

  it('amenidades desconocidas o vacías se ignoran', () => {
    expect(leerFiltrosFrontend({ amenidades: 'SAUNA,,' }).amenidades).toBeUndefined();
    expect(leerFiltrosFrontend({ amenidades: 'SAUNA,CANCHA' }).amenidades).toEqual(['CANCHA']);
  });

  it('una sola amenidad activa ya cuenta como filtro', () => {
    expect(hayFiltrosFrontend(leerFiltrosFrontend({ amenidades: 'CANCHA' }))).toBe(true);
  });
});

describe('filtrarEnNavegador | área de lote, parqueaderos y amenidades', () => {
  it('el área de lote es un mínimo e incluye el valor exacto', () => {
    expect(ids(filtrarEnNavegador(CON_LOTE, { areaLoteMin: 250 }))).toEqual([
      'lote-grande',
      'cancha',
    ]);
  });

  it('parqueaderos es un mínimo', () => {
    expect(ids(filtrarEnNavegador(CON_LOTE, { parqueaderos: 2 }))).toEqual([
      'lote-grande',
      'cancha',
    ]);
  });

  it('las amenidades pedidas deben estar todas', () => {
    expect(ids(filtrarEnNavegador(CON_LOTE, { amenidades: ['PISCINA'] }))).toEqual([
      'lote-chico',
      'lote-grande',
    ]);
    expect(ids(filtrarEnNavegador(CON_LOTE, { amenidades: ['PISCINA', 'GIMNASIO'] }))).toEqual([
      'lote-grande',
    ]);
    expect(filtrarEnNavegador(CON_LOTE, { amenidades: ['PISCINA', 'CANCHA'] })).toEqual([]);
  });

  it('una tarjeta sin el dato no cumple el filtro activo', () => {
    for (const filtro of [
      { areaLoteMin: 1 },
      { parqueaderos: 1 },
      { amenidades: ['CANCHA'] as const },
    ]) {
      expect(ids(filtrarEnNavegador(CON_LOTE, filtro))).not.toContain('sin-datos');
    }
  });

  it('se combinan con los demás filtros con «y»', () => {
    expect(
      ids(
        filtrarEnNavegador(CON_LOTE, {
          areaLoteMin: 100,
          parqueaderos: 3,
          amenidades: ['PISCINA'],
        }),
      ),
    ).toEqual(['lote-grande']);
  });
});

describe('condición de la obra (AC1.7.12)', () => {
  const tarjetas = [
    t('gris', { condicion: 'OBRA_GRIS' }),
    t('nuevo', { condicion: 'A_ESTRENAR' }),
    t('sin-condicion'),
  ];

  it('filtra por la condición exacta; sin el dato no cumple', () => {
    expect(
      ids(filtrarEnNavegador(tarjetas, leerFiltrosFrontend({ condicion: 'OBRA_GRIS' }))),
    ).toEqual(['gris']);
  });

  it('un valor fuera del catálogo se ignora y no filtra', () => {
    const filtros = leerFiltrosFrontend({ condicion: 'NUEVO' });
    expect(filtros.condicion).toBeUndefined();
    expect(ids(filtrarEnNavegador(tarjetas, filtros))).toHaveLength(3);
  });
});

describe('condicionesDe', () => {
  const valores = (operacion: Parameters<typeof condicionesDe>[0]) =>
    condicionesDe(operacion).map((c) => c.value);

  it('venta: las cuatro; alquiler: a estrenar y usado; proyecto: ninguna', () => {
    expect(valores('VENTA')).toEqual(['OBRA_NEGRA', 'OBRA_GRIS', 'A_ESTRENAR', 'USADO']);
    expect(valores('ALQUILER')).toEqual(['A_ESTRENAR', 'USADO']);
    expect(valores('PROYECTO_SOBRE_PLANOS')).toEqual([]);
  });
});
