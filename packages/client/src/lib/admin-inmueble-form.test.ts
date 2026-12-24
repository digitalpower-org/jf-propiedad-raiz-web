import { describe, expect, it } from 'vitest';
import type { PropertyDetail } from '@jf/shared-types';
import {
  aCuerpo,
  conTraduccionAutomatica,
  desdeInmueble,
  esEnlaceYouTube,
  normalizarEnlaceYouTube,
  faltantesParaPublicar,
  filasPuntosInteres,
  formularioVacio,
  seTraduceAlGuardar,
  todasConTraduccionAutomatica,
  traduccionesPorReintentar,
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

describe('aCuerpo | reintentar un campo «Pendiente» (AC0.5.6)', () => {
  const pendiente = detalle({
    titulo: { es: 'Casa', en: 'Old house', autoTranslate: true, enPendiente: true },
  });

  it('con traducción automática no reenvía el inglés viejo, para que el backend lo traduzca', () => {
    const cuerpo = aCuerpo(
      minimo({ titulo: { es: 'Casa', en: 'Old house' } }),
      'editar',
      pendiente,
    );
    expect(cuerpo.titulo).toEqual({ es: 'Casa', en: '' });
    expect(seTraduceAlGuardar({ es: 'Casa', en: 'Old house' }, pendiente.titulo)).toBe(true);
  });

  it('con traducción automática apagada conserva el inglés: se escribe a mano', () => {
    const cuerpo = aCuerpo(
      minimo({ titulo: { es: 'Casa', en: 'Old house', auto: false } }),
      'editar',
      pendiente,
    );
    expect(cuerpo.titulo).toEqual({ es: 'Casa', en: 'Old house', autoTranslate: false });
  });

  it('un inglés corregido a mano se envía tal cual', () => {
    const cuerpo = aCuerpo(
      minimo({ titulo: { es: 'Casa', en: 'Nice house' } }),
      'editar',
      pendiente,
    );
    expect(cuerpo.titulo).toEqual({ es: 'Casa', en: 'Nice house' });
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

describe('videos y panorámicas (US4.3)', () => {
  const VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
  const PANORAMA = { derivados: [{ clave: 'p-640.webp', ancho: 640, alto: 320 }] };

  it('reconoce los tres formatos de YouTube (AC4.3.1)', () => {
    for (const url of [
      VIDEO,
      'https://youtube.com/watch?feature=share&v=dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=30',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ?si=abc',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://youtube.com/shorts/dQw4w9WgXcQ?si=abc',
      'https://m.youtube.com/shorts/dQw4w9WgXcQ',
      `  ${VIDEO}  `,
    ])
      expect(esEnlaceYouTube(url), url).toBe(true);
  });

  it('rechaza lo que no es un video de YouTube (AC4.3.2)', () => {
    for (const url of [
      'https://vimeo.com/123456',
      'https://www.youtube.com/channel/UC123',
      'https://youtu.be/corto',
      'https://www.youtube.com/shorts/corto',
      'https://evil.com/?u=https://youtu.be/dQw4w9WgXcQ',
      'youtube.com/watch?v=dQw4w9WgXcQ',
      'hola',
    ])
      expect(esEnlaceYouTube(url), url).toBe(false);
  });

  it('los Shorts se guardan como enlace clásico del mismo video', () => {
    expect(normalizarEnlaceYouTube('https://youtube.com/shorts/dQw4w9WgXcQ?si=abc')).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
    expect(normalizarEnlaceYouTube(` ${VIDEO} `)).toBe(VIDEO);
    const cuerpo = aCuerpo(
      minimo({ videos: ['https://www.youtube.com/shorts/dQw4w9WgXcQ'] }),
      'crear',
    );
    expect(cuerpo.videos).toEqual(['https://www.youtube.com/watch?v=dQw4w9WgXcQ']);
  });

  it('valida cada fila de video con su mensaje en español', () => {
    const e = validarFormulario(minimo({ videos: [VIDEO, '', 'https://vimeo.com/1'] }));
    expect(e['videos.0']).toBeUndefined();
    expect(e['videos.1']).toBe('Pegue el enlace de YouTube o quite esta fila.');
    expect(e['videos.2']).toMatch(/^Use un enlace de YouTube/);
    expect(e.videos).toBe('Como máximo 2 videos.');
  });

  it('no permite más de 3 panorámicas', () => {
    const e = validarFormulario(minimo({ panoramas: [PANORAMA, PANORAMA, PANORAMA, PANORAMA] }));
    expect(e.panoramas).toBe('Como máximo 3 panorámicas.');
    expect(validarFormulario(minimo({ panoramas: [PANORAMA] })).panoramas).toBeUndefined();
  });

  it('carga los videos y panorámicas guardados', () => {
    const f = desdeInmueble(detalle({ videos: [VIDEO], panoramas: [PANORAMA] }));
    expect(f.videos).toEqual([VIDEO]);
    expect(f.panoramas).toEqual([PANORAMA]);
    expect(desdeInmueble(detalle()).videos).toEqual([]);
  });

  it('al crear, solo envía videos y panorámicas si hay', () => {
    expect(aCuerpo(minimo(), 'crear')).not.toHaveProperty('videos');
    expect(aCuerpo(minimo(), 'crear')).not.toHaveProperty('panoramas');
    const cuerpo = aCuerpo(minimo({ videos: [` ${VIDEO} `], panoramas: [PANORAMA] }), 'crear');
    expect(cuerpo.videos).toEqual([VIDEO]);
    expect(cuerpo.panoramas).toEqual([PANORAMA]);
  });

  it('al editar, siempre envía las panorámicas (la lista vacía las quita)', () => {
    const guardado = detalle({ panoramas: [PANORAMA] });
    expect(aCuerpo(minimo(), 'editar', guardado).panoramas).toEqual([]);
  });

  it('al editar, envía los videos solo si cambiaron: el backend consulta YouTube por cada uno', () => {
    const guardado = detalle({ videos: [VIDEO] });
    expect(aCuerpo(minimo({ videos: [VIDEO] }), 'editar', guardado)).not.toHaveProperty('videos');
    expect(aCuerpo(minimo({ videos: [] }), 'editar', guardado).videos).toEqual([]);
    const otro = 'https://youtu.be/aaaaaaaaaaa';
    expect(aCuerpo(minimo({ videos: [VIDEO, otro] }), 'editar', guardado).videos).toEqual([
      VIDEO,
      otro,
    ]);
    // Sin el inmueble guardado no hay con qué comparar: se envían.
    expect(aCuerpo(minimo({ videos: [VIDEO] }), 'editar').videos).toEqual([VIDEO]);
  });
});

describe('traducción automática por campo (AC4.1.4, AC0.5.6, AC0.5.11)', () => {
  const PROYECTO = (over: Partial<FormInmueble> = {}) =>
    minimo({
      operacion: 'PROYECTO_SOBRE_PLANOS',
      proyecto: {
        etapa: { es: 'Preventa', en: '' },
        fechaEntregaEstimada: '',
        unidadesDisponibles: '',
      },
      ...over,
    });

  it('carga el interruptor apagado si el backend lo tiene apagado', () => {
    const f = desdeInmueble(
      detalle({
        titulo: { es: 'Apto', en: 'Flat', autoTranslate: false },
        puntosInteres: [{ etiqueta: { es: 'Parque', en: 'Park', autoTranslate: false } }],
      }),
    );
    expect(f.titulo.auto).toBe(false);
    expect(f.descripcion.auto).toBeUndefined();
    expect(f.puntosInteres[0]?.etiqueta.auto).toBe(false);
  });

  it('el estado guardado de cada punto de interés: una categoría sin detalle no lleva', () => {
    const filas = filasPuntosInteres([
      { etiqueta: { es: 'Parque', en: 'Park' } },
      { etiqueta: { es: 'Lago', en: '', enPendiente: true } },
      { categoria: 'SALUD', etiqueta: { es: 'Salud', en: 'Healthcare' } },
    ]);
    expect(filas.map((f) => f.estado)).toEqual(['Actualizada', 'Pendiente', undefined]);
  });

  it('envía autoTranslate: false solo en los campos apagados', () => {
    const f = minimo({
      titulo: { es: 'Casa', en: 'House', auto: false },
      descripcion: { es: 'Bonita', en: '', auto: true },
      puntosInteres: [
        {
          id: 'a',
          categoria: 'PERSONALIZADO',
          etiqueta: { es: 'Parque', en: '', auto: false },
          original: { es: '', en: '' },
        },
      ],
    });
    const crear = aCuerpo(f, 'crear');
    expect(crear.titulo).toEqual({ es: 'Casa', en: 'House', autoTranslate: false });
    expect(crear.descripcion).toEqual({ es: 'Bonita' });
    expect(crear.puntosInteres).toEqual([{ etiqueta: { es: 'Parque', autoTranslate: false } }]);
    const editar = aCuerpo(f, 'editar', detalle());
    expect(editar.titulo).toEqual({ es: 'Casa', en: 'House', autoTranslate: false });
    expect(editar.descripcion).toEqual({ es: 'Bonita', en: '' });
  });

  it('con la traducción apagada no se anuncia traducción al guardar', () => {
    expect(seTraduceAlGuardar({ es: 'Nuevo', en: '', auto: false }, { es: 'Viejo' })).toBe(false);
    expect(seTraduceAlGuardar({ es: 'Nuevo', en: '' }, { es: 'Viejo' })).toBe(true);
  });

  it('el interruptor global pone el mismo valor en todos los campos, también proyecto y puntos', () => {
    const f = PROYECTO({
      puntosInteres: [
        {
          id: 'a',
          categoria: 'PERSONALIZADO',
          etiqueta: { es: 'Parque', en: '' },
          original: { es: '', en: '' },
        },
      ],
    });
    expect(todasConTraduccionAutomatica(f)).toBe(true);
    const apagado = conTraduccionAutomatica(f, false);
    expect(
      [
        apagado.titulo,
        apagado.descripcion,
        apagado.acabados,
        apagado.proyecto.etapa,
        apagado.puntosInteres[0]!.etiqueta,
      ].map((t) => t.auto),
    ).toEqual([false, false, false, false, false]);
    expect(todasConTraduccionAutomatica(apagado)).toBe(false);
    expect(
      todasConTraduccionAutomatica({ ...apagado, titulo: { ...apagado.titulo, auto: true } }),
    ).toBe(false);
    expect(todasConTraduccionAutomatica(conTraduccionAutomatica(apagado, true))).toBe(true);
  });

  it('lista para reintentar solo los campos guardados «Pendiente» con traducción automática', () => {
    const guardado = detalle({
      operacion: 'PROYECTO_SOBRE_PLANOS',
      titulo: { es: 'Apto', en: '', enPendiente: true },
      descripcion: { es: 'Desc', en: 'Desc EN' },
      acabados: { es: 'Madera', en: 'Old', enPendiente: true },
      proyecto: { etapa: { es: 'Preventa', en: '' } },
      puntosInteres: [{ etiqueta: { es: 'Lago', en: '', enPendiente: true } }],
    });
    const f = desdeInmueble(guardado);
    expect(traduccionesPorReintentar(f, guardado)).toEqual([
      'Título',
      'Acabados',
      'Etapa',
      'Punto de interés 1',
    ]);
    // Apagados: el inglés se corrige a mano, reintentar no lo arreglaría.
    expect(traduccionesPorReintentar(conTraduccionAutomatica(f, false), guardado)).toEqual([]);
    expect(traduccionesPorReintentar(f, undefined)).toEqual([]);
    // Sin español guardado no hay nada que traducir.
    const vacio = detalle({ descripcion: { es: '', en: '' } });
    expect(traduccionesPorReintentar(desdeInmueble(vacio), vacio)).toEqual([]);
  });
});

describe('condición de la obra (AC1.7.12)', () => {
  it('un alquiler en obra gris no pasa la validación', () => {
    expect(
      validarFormulario(minimo({ operacion: 'ALQUILER', condicion: 'OBRA_GRIS' })).condicion,
    ).toBe('Un alquiler solo puede ser «A estrenar» o «Usado».');
  });

  it('una venta en obra negra es válida y se envía', () => {
    const f = minimo({ condicion: 'OBRA_NEGRA' });
    expect(validarFormulario(f).condicion).toBeUndefined();
    expect(aCuerpo(f, 'crear').condicion).toBe('OBRA_NEGRA');
  });

  it('sin condición no se envía', () => {
    expect(aCuerpo(minimo(), 'crear')).not.toHaveProperty('condicion');
  });

  it('en un proyecto no se valida ni se envía', () => {
    const f = minimo({ operacion: 'PROYECTO_SOBRE_PLANOS', condicion: 'OBRA_GRIS' });
    expect(validarFormulario(f).condicion).toBeUndefined();
    expect(aCuerpo(f, 'crear')).not.toHaveProperty('condicion');
  });

  it('al editar carga la condición guardada', () => {
    expect(desdeInmueble(detalle({ condicion: 'USADO' })).condicion).toBe('USADO');
    expect(desdeInmueble(detalle()).condicion).toBe('');
  });
});

describe('enlace de Google Maps (AC1.7.13)', () => {
  const enlaceMapa = 'https://maps.app.goo.gl/AbCdEf123456';

  it('es opcional: vacío no da error ni se envía', () => {
    expect(validarFormulario(minimo({ enlaceMapa: ' ' })).enlaceMapa).toBeUndefined();
    expect(aCuerpo(minimo(), 'crear')).not.toHaveProperty('enlaceMapa');
  });

  it('se envía sin los espacios de los lados', () => {
    const f = minimo({ enlaceMapa: ` ${enlaceMapa} ` });
    expect(validarFormulario(f).enlaceMapa).toBeUndefined();
    expect(aCuerpo(f, 'crear').enlaceMapa).toBe(enlaceMapa);
  });

  it('un enlace de otro sitio da error junto al campo', () => {
    expect(validarFormulario(minimo({ enlaceMapa: 'https://ejemplo.com' })).enlaceMapa).toBe(
      'Use un enlace de Google Maps: en Maps, «Compartir» → «Copiar enlace».',
    );
  });

  it('al editar carga el enlace guardado', () => {
    expect(desdeInmueble(detalle({ enlaceMapa })).enlaceMapa).toBe(enlaceMapa);
    expect(desdeInmueble(detalle()).enlaceMapa).toBe('');
  });
});

describe('aCuerpo | vaciar un dato opcional al editar (AC4.1.13)', () => {
  const guardado = detalle({
    operacion: 'VENTA',
    estrato: 4,
    predial: 900000,
    administracion: 250000,
    antiguedad: '2018',
    condicion: 'USADO',
    areaConstruida: 85.5,
    areaLote: 120,
    dormitorios: 3,
    banos: 2,
    parqueaderos: 1,
    deposito: 1,
    enlaceMapa: 'https://maps.app.goo.gl/AbCdEf123456',
  });
  const vaciado = {
    ...desdeInmueble(guardado),
    estrato: '',
    predial: '',
    administracion: ' ',
    antiguedad: '',
    condicion: '',
    areaConstruida: '',
    areaLote: '',
    dormitorios: '',
    banos: '',
    parqueaderos: '',
    deposito: '',
    enlaceMapa: '',
  } as const;

  it('envía null para que el backend borre lo que estaba guardado', () => {
    expect(aCuerpo(vaciado, 'editar', guardado)).toMatchObject({
      estrato: null,
      predial: null,
      administracion: null,
      antiguedad: null,
      condicion: null,
      areaConstruida: null,
      areaLote: null,
      dormitorios: null,
      banos: null,
      parqueaderos: null,
      deposito: null,
      enlaceMapa: null,
    });
  });

  it('un cero guardado también se puede borrar', () => {
    const conCero = detalle({ parqueaderos: 0 });
    const f = { ...desdeInmueble(conCero), parqueaderos: '' };
    expect(aCuerpo(f, 'editar', conCero)).toMatchObject({ parqueaderos: null });
  });

  it('no envía nada si no había dato guardado, ni al crear', () => {
    const sinDatos = detalle({ estrato: undefined, banos: undefined } as Partial<PropertyDetail>);
    const cuerpo = aCuerpo(desdeInmueble(sinDatos), 'editar', sinDatos);
    expect(cuerpo).not.toHaveProperty('estrato');
    expect(cuerpo).not.toHaveProperty('banos');
    expect(Object.values(aCuerpo(vaciado, 'crear'))).not.toContain(null);
  });

  it('en un proyecto la condición no se toca', () => {
    const f = { ...vaciado, operacion: 'PROYECTO_SOBRE_PLANOS' } as const;
    expect(aCuerpo(f, 'editar', guardado)).not.toHaveProperty('condicion');
  });
});
