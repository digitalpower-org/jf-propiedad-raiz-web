import { describe, expect, it } from 'vitest';
import type { PropertyDetail } from '@jf/shared-types';
import {
  aCuerpo,
  desdeInmueble,
  faltantesParaPublicar,
  filasPuntosInteres,
  formularioVacio,
  validarFormulario,
  type FilaPuntoInteres,
  type FormInmueble,
} from './admin-inmueble-form';

/** Formulario mínimo válido (lo obligatorio para crear, AC1.7.3 sin fotos). */
const minimo = (over: Partial<FormInmueble> = {}): FormInmueble => ({
  ...formularioVacio(),
  operacion: 'VENTA',
  tipo: 'CASA',
  titulo: { es: 'Casa en Envigado', en: '' },
  departamento: 'Antioquia',
  municipio: 'Envigado',
  precio: '450000000',
  ...over,
});

const detalle = (over: Partial<PropertyDetail> = {}): PropertyDetail =>
  ({
    id: 'p1',
    codigo: 'JF-0001',
    slug: 'casa-JF-0001',
    status: 'HIDDEN',
    operacion: 'ALQUILER',
    tipo: 'APARTAMENTO',
    titulo: { es: 'Apto', en: 'Flat' },
    descripcion: { es: 'Desc', en: '' },
    precio: 1200000,
    departamento: 'Antioquia',
    municipio: 'Medellín',
    estrato: 4,
    administracion: 250000,
    dormitorios: 3,
    areaConstruida: 85.5,
    amenidades: ['PISCINA'],
    destacada: true,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    ...over,
  }) as PropertyDetail;

describe('validarFormulario', () => {
  it('control: el mínimo no tiene errores', () => {
    expect(validarFormulario(minimo())).toEqual({});
  });

  it('exige los campos obligatorios, en español', () => {
    const errores = validarFormulario(formularioVacio());
    expect(errores).toMatchObject({
      operacion: 'Elija la operación.',
      tipo: 'Elija el tipo de inmueble.',
      'titulo.es': 'Escriba el título en español.',
      departamento: 'Elija el departamento.',
      municipio: 'Elija el municipio.',
      precio: 'Escriba el precio.',
    });
  });

  it('el precio debe ser un entero mayor que cero', () => {
    expect(validarFormulario(minimo({ precio: '0' })).precio).toBe(
      'El precio debe ser un número entero mayor que 0.',
    );
    expect(validarFormulario(minimo({ precio: '12.5' })).precio).toBeDefined();
    expect(validarFormulario(minimo({ precio: 'abc' })).precio).toBeDefined();
  });

  it('el municipio debe pertenecer al departamento', () => {
    expect(validarFormulario(minimo({ municipio: 'Cali' })).municipio).toBe(
      'Elija un municipio de Antioquia.',
    );
  });

  it('estrato entre 1 y 6 y conteos enteros no negativos', () => {
    expect(validarFormulario(minimo({ estrato: '7' })).estrato).toBe('El estrato va de 1 a 6.');
    expect(validarFormulario(minimo({ dormitorios: '-1' })).dormitorios).toBe(
      'Escriba un número entero (0 o más).',
    );
    expect(validarFormulario(minimo({ areaConstruida: '0' })).areaConstruida).toBe(
      'Escriba un número mayor que 0.',
    );
  });

  it('la fecha de entrega del proyecto es AAAA-MM, solo si es proyecto', () => {
    const proyecto = {
      etapa: { es: '', en: '' },
      fechaEntregaEstimada: '2027/05',
      unidadesDisponibles: '',
    };
    expect(
      validarFormulario(minimo({ operacion: 'PROYECTO_SOBRE_PLANOS', proyecto }))[
        'proyecto.fechaEntregaEstimada'
      ],
    ).toBe('Use el formato AAAA-MM (por ejemplo 2027-05).');
    expect(validarFormulario(minimo({ proyecto }))).toEqual({});
  });
});

describe('aCuerpo', () => {
  it('al crear envía lo obligatorio y omite lo vacío', () => {
    expect(aCuerpo(minimo(), 'crear')).toEqual({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa en Envigado' },
      departamento: 'Antioquia',
      municipio: 'Envigado',
      precio: 450000000,
      destacada: false,
      amenidades: [],
    });
  });

  it('convierte números, recorta textos e incluye el inglés solo si existe', () => {
    const cuerpo = aCuerpo(
      minimo({
        titulo: { es: '  Casa  ', en: ' House ' },
        descripcion: { es: 'Bonita', en: '' },
        estrato: '4',
        areaConstruida: '85,5',
        dormitorios: '3',
        administracion: '250.000',
        amenidades: ['PISCINA', 'GIMNASIO'],
      }),
      'crear',
    );
    expect(cuerpo).toMatchObject({
      titulo: { es: 'Casa', en: 'House' },
      descripcion: { es: 'Bonita' },
      estrato: 4,
      areaConstruida: 85.5,
      dormitorios: 3,
      administracion: 250000,
      amenidades: ['PISCINA', 'GIMNASIO'],
    });
  });

  it('al editar permite vaciar descripción, acabados y el inglés', () => {
    const cuerpo = aCuerpo(minimo(), 'editar');
    expect(cuerpo).toMatchObject({
      titulo: { es: 'Casa en Envigado', en: '' },
      descripcion: { es: '', en: '' },
      acabados: { es: '', en: '' },
    });
  });

  it('el bloque de proyecto solo va con operación «Proyecto» (AC4.1.5)', () => {
    const proyecto = {
      etapa: { es: 'Preventa', en: '' },
      fechaEntregaEstimada: '2027-05',
      unidadesDisponibles: '12',
    };
    expect(aCuerpo(minimo({ proyecto }), 'crear')).not.toHaveProperty('proyecto');
    expect(
      aCuerpo(minimo({ operacion: 'PROYECTO_SOBRE_PLANOS', proyecto }), 'crear'),
    ).toMatchObject({
      proyecto: {
        etapa: { es: 'Preventa' },
        fechaEntregaEstimada: '2027-05',
        unidadesDisponibles: 12,
      },
    });
  });
});

describe('desdeInmueble', () => {
  it('lleva el detalle al formulario y vuelve igual al cuerpo', () => {
    const f = desdeInmueble(detalle());
    expect(f).toMatchObject({
      operacion: 'ALQUILER',
      tipo: 'APARTAMENTO',
      titulo: { es: 'Apto', en: 'Flat' },
      descripcion: { es: 'Desc', en: '' },
      precio: '1200000',
      estrato: '4',
      administracion: '250000',
      dormitorios: '3',
      areaConstruida: '85.5',
      amenidades: ['PISCINA'],
      destacada: true,
      banos: '',
    });
    expect(aCuerpo(f, 'crear')).toMatchObject({ precio: 1200000, areaConstruida: 85.5 });
  });
});

describe('faltantesParaPublicar (AC1.7.3, AC4.1.6)', () => {
  it('sin fotos falta al menos una foto', () => {
    expect(faltantesParaPublicar(minimo(), 0)).toEqual(['Al menos una foto']);
  });

  it('con todo y una foto no falta nada', () => {
    expect(faltantesParaPublicar(minimo(), 1)).toEqual([]);
  });

  it('nombra en español los datos que faltan', () => {
    expect(faltantesParaPublicar(formularioVacio(), 0)).toEqual([
      'Operación',
      'Tipo de inmueble',
      'Título en español',
      'Departamento',
      'Municipio',
      'Precio',
      'Al menos una foto',
    ]);
  });
});

describe('fotos en el cuerpo (US4.2)', () => {
  const unaFoto = { derivados: [{ clave: 'x-320.webp', ancho: 320, alto: 240 }] };

  it('al crear envía las fotos solo si hay alguna', () => {
    expect(aCuerpo(minimo(), 'crear')).not.toHaveProperty('fotos');
    expect(aCuerpo(minimo({ fotos: [unaFoto] }), 'crear')).toMatchObject({ fotos: [unaFoto] });
  });

  it('al editar siempre envía la lista (vacía permite quitar todas)', () => {
    expect(aCuerpo(minimo(), 'editar')).toMatchObject({ fotos: [] });
  });

  it('desdeInmueble trae las fotos del detalle', () => {
    expect(desdeInmueble(detalle({ fotos: [unaFoto] })).fotos).toEqual([unaFoto]);
  });
});

describe('puntos de interés (AC2.4.4, AC4.1.3)', () => {
  const fila = (over: Partial<FilaPuntoInteres> = {}): FilaPuntoInteres => ({
    id: 'punto-0',
    categoria: 'EDUCACION',
    etiqueta: { es: '', en: '' },
    original: { es: '', en: '' },
    ...over,
  });

  it('una categoría sin detalle envía su propio nombre en los dos idiomas', () => {
    const cuerpo = aCuerpo(minimo({ puntosInteres: [fila()] }), 'crear');
    expect(cuerpo.puntosInteres).toEqual([
      { categoria: 'EDUCACION', etiqueta: { es: 'Educación', en: 'Education' } },
    ]);
  });

  it('un ítem personalizado va sin categoría y omite el inglés vacío', () => {
    const cuerpo = aCuerpo(
      minimo({
        puntosInteres: [fila({ categoria: 'PERSONALIZADO', etiqueta: { es: ' Parque ', en: '' } })],
      }),
      'crear',
    );
    expect(cuerpo.puntosInteres).toEqual([{ etiqueta: { es: 'Parque' } }]);
  });

  it('si cambia el español y el inglés es el anterior, omite el inglés para retraducir', () => {
    const original = { es: 'Colegio a 5 min', en: 'School 5 min away' };
    const cambiado = fila({ etiqueta: { es: 'Colegio a 10 min', en: original.en }, original });
    const igual = fila({ etiqueta: { ...original }, original });
    const cuerpo = aCuerpo(minimo({ puntosInteres: [cambiado, igual] }), 'editar');
    expect(cuerpo.puntosInteres).toEqual([
      { categoria: 'EDUCACION', etiqueta: { es: 'Colegio a 10 min' } },
      { categoria: 'EDUCACION', etiqueta: original },
    ]);
  });

  it('al crear sin puntos no envía la lista; al editar envía la lista vacía', () => {
    expect(aCuerpo(minimo(), 'crear')).not.toHaveProperty('puntosInteres');
    expect(aCuerpo(minimo(), 'editar').puntosInteres).toEqual([]);
  });

  it('exige el español en un ítem personalizado y si hay inglés', () => {
    const errores = validarFormulario(
      minimo({
        puntosInteres: [
          fila({ categoria: 'PERSONALIZADO' }),
          fila({ etiqueta: { es: '', en: 'School' } }),
          fila(),
        ],
      }),
    );
    expect(errores['puntosInteres.0.etiqueta.es']).toBe('Escriba el punto de interés en español.');
    expect(errores['puntosInteres.1.etiqueta.es']).toBe('Escriba también el detalle en español.');
    expect(errores['puntosInteres.2.etiqueta.es']).toBeUndefined();
  });

  it('al cargar, una categoría cuya etiqueta es su nombre se muestra sin detalle', () => {
    const filas = filasPuntosInteres([
      { categoria: 'SALUD', etiqueta: { es: 'Salud', en: 'Healthcare' } },
      { categoria: 'DEPORTE_RECREACION', etiqueta: { es: 'Cancha sintética', en: 'Turf field' } },
      { etiqueta: { es: 'Parque', en: 'Park' } },
    ]);
    expect(filas.map((f) => [f.categoria, f.etiqueta.es])).toEqual([
      ['SALUD', ''],
      ['DEPORTE_RECREACION', 'Cancha sintética'],
      ['PERSONALIZADO', 'Parque'],
    ]);
    expect(filas[0]!.original).toEqual({ es: 'Salud', en: 'Healthcare' });
  });

  it('desdeInmueble carga los puntos del detalle', () => {
    const form = desdeInmueble(
      detalle({ puntosInteres: [{ etiqueta: { es: 'Parque', en: 'Park' } }] }),
    );
    expect(form.puntosInteres).toHaveLength(1);
  });
});

describe('aCuerpo | inglés viejo al editar (AC0.5.5)', () => {
  const guardado = {
    titulo: { es: 'Casa', en: 'House' },
    descripcion: { es: 'Bonita', en: 'Nice' },
  };
  const base = detalle(guardado);

  it('si cambió el español y el inglés es el guardado, envía el inglés vacío para retraducir', () => {
    const cuerpo = aCuerpo(
      minimo({
        titulo: { es: 'Casa grande', en: 'House' },
        descripcion: { es: 'Bonita', en: 'Nice' },
      }),
      'editar',
      base,
    );
    expect(cuerpo.titulo).toEqual({ es: 'Casa grande', en: '' });
    expect(cuerpo.descripcion).toEqual({ es: 'Bonita', en: 'Nice' });
  });

  it('un inglés editado a mano se respeta aunque cambie el español', () => {
    const cuerpo = aCuerpo(
      minimo({ titulo: { es: 'Casa grande', en: 'Big house' } }),
      'editar',
      base,
    );
    expect(cuerpo.titulo).toEqual({ es: 'Casa grande', en: 'Big house' });
  });
});

describe('administración y predial: pesos enteros (AC4.1.12)', () => {
  it('rechaza texto y decimales; envía la cifra como número', () => {
    expect(validarFormulario(minimo({ administracion: 'hola', predial: '2.500,5' }))).toEqual({
      administracion: 'Escriba un valor en pesos, sin decimales.',
      predial: 'Escriba un valor en pesos, sin decimales.',
    });
    expect(aCuerpo(minimo({ administracion: '350.000', predial: '0' }), 'crear')).toMatchObject({
      administracion: 350000,
      predial: 0,
    });
  });

  it('los numéricos rechazan letras y signos', () => {
    const e = validarFormulario(
      minimo({ precio: '45O.000', estrato: '-3', dormitorios: 'tres', areaLote: '+12' }),
    );
    expect(Object.keys(e).sort()).toEqual(['areaLote', 'dormitorios', 'estrato', 'precio']);
  });
});
