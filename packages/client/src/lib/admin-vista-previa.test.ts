import { describe, expect, it } from 'vitest';
import type { PropertyDetail } from '@jf/shared-types';
import { formularioVacio, type FormInmueble } from './admin-inmueble-form';
import {
  camposQueSeTraducen,
  faltantesParaVistaPrevia,
  fichaPrevia,
  tarjetaPrevia,
} from './admin-vista-previa';

const AHORA = '2026-12-05T12:00:00.000Z';

const minimo = (over: Partial<FormInmueble> = {}): FormInmueble => ({
  ...formularioVacio(),
  operacion: 'VENTA',
  tipo: 'CASA',
  titulo: { es: 'Casa en Rionegro', en: '' },
  departamento: 'Antioquia',
  municipio: 'Rionegro',
  precio: '450.000.000',
  ...over,
});

const guardado: PropertyDetail = {
  id: 'p1',
  codigo: 'JF-0007',
  slug: 'casa-en-rionegro-JF-0007',
  status: 'HIDDEN',
  operacion: 'VENTA',
  tipo: 'CASA',
  titulo: { es: 'Casa en Rionegro', en: 'House in Rionegro' },
  descripcion: { es: '', en: '' },
  precio: 450000000,
  departamento: 'Antioquia',
  municipio: 'Rionegro',
  destacada: false,
  videos: ['https://www.youtube.com/watch?v=abc'],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
};

describe('fichaPrevia (AC4.1.9)', () => {
  it('sin lo mínimo no hay ficha y dice qué falta (la foto no es necesaria)', () => {
    const f = minimo({ titulo: { es: '', en: '' }, precio: '' });
    expect(fichaPrevia(f, undefined, AHORA)).toBeNull();
    expect(faltantesParaVistaPrevia(f)).toEqual(['Título en español', 'Precio']);
  });

  it('usa el estado sin guardar y omite lo inválido o vacío', () => {
    const ficha = fichaPrevia(
      minimo({ estrato: '9', dormitorios: '3', banos: 'dos', areaConstruida: '85,5' }),
      undefined,
      AHORA,
    );
    expect(ficha).toMatchObject({ precio: 450000000, dormitorios: 3, areaConstruida: 85.5 });
    expect(ficha).not.toHaveProperty('estrato');
    expect(ficha).not.toHaveProperty('banos');
    expect(ficha).not.toHaveProperty('acabados');
    expect(ficha?.createdAt).toBe(AHORA);
  });

  it('en inglés: el editado a mano o el guardado; si el español cambió, cae al español', () => {
    // Inglés borrado a mano: al guardar se retraduce; mientras tanto se ve el español.
    const borrado = fichaPrevia(minimo(), guardado, AHORA);
    expect(borrado?.titulo).toEqual({ es: 'Casa en Rionegro' });

    const cambiado = fichaPrevia(
      minimo({ titulo: { es: 'Casa campestre', en: 'House in Rionegro' } }),
      guardado,
      AHORA,
    );
    expect(cambiado?.titulo).toEqual({ es: 'Casa campestre' });

    const manual = fichaPrevia(
      minimo({ titulo: { es: 'Casa campestre', en: 'Country house' } }),
      guardado,
      AHORA,
    );
    expect(manual?.titulo).toEqual({ es: 'Casa campestre', en: 'Country house' });
  });

  it('conserva código y fechas de lo guardado', () => {
    const ficha = fichaPrevia(
      minimo({ titulo: { es: 'Casa en Rionegro', en: 'House in Rionegro' } }),
      guardado,
      AHORA,
    );
    expect(ficha).toMatchObject({ codigo: 'JF-0007', createdAt: guardado.createdAt });
  });

  it('videos y panorámicas salen del formulario, aunque no estén guardados (US4.3)', () => {
    const panorama = { derivados: [{ clave: 'p-640.webp', ancho: 640, alto: 320 }] };
    const ficha = fichaPrevia(
      minimo({
        videos: ['https://youtu.be/dQw4w9WgXcQ', 'no es un enlace'],
        panoramas: [panorama],
      }),
      guardado,
      AHORA,
    );
    // Solo los enlaces válidos entran a la vista previa.
    expect(ficha?.videos).toEqual(['https://youtu.be/dQw4w9WgXcQ']);
    expect(ficha?.panoramas).toEqual([panorama]);
  });

  it('sin videos ni panorámicas en el formulario no los muestra, aunque estén guardados', () => {
    const ficha = fichaPrevia(minimo({}), guardado, AHORA);
    expect(ficha).not.toHaveProperty('videos');
    expect(ficha).not.toHaveProperty('panoramas');
  });

  it('puntos de interés: solo los completos', () => {
    const ficha = fichaPrevia(
      minimo({
        puntosInteres: [
          {
            id: 'a',
            categoria: 'SALUD',
            etiqueta: { es: '', en: '' },
            original: { es: '', en: '' },
          },
          {
            id: 'b',
            categoria: 'PERSONALIZADO',
            etiqueta: { es: '', en: '' },
            original: { es: '', en: '' },
          },
          {
            id: 'c',
            categoria: '',
            etiqueta: { es: 'Sin categoría', en: '' },
            original: { es: '', en: '' },
          },
        ],
      }),
      undefined,
      AHORA,
    );
    expect(ficha?.puntosInteres).toEqual([{ categoria: 'SALUD' }]);
  });
});

describe('tarjetaPrevia', () => {
  it('la portada son los derivados de la primera foto', () => {
    const derivados = [{ clave: 'a-640.webp', ancho: 640, alto: 480 }];
    const ficha = fichaPrevia(minimo({ fotos: [{ derivados }] }), undefined, AHORA);
    expect(tarjetaPrevia(ficha!)).toMatchObject({ portada: derivados, titulo: ficha!.titulo });
  });

  it('muestra el enlace de Google Maps solo si es válido (AC2.4.12)', () => {
    const enlaceMapa = 'https://maps.app.goo.gl/AbCdEf123456';
    expect(fichaPrevia(minimo({ enlaceMapa }), undefined, AHORA)).toMatchObject({ enlaceMapa });
    expect(
      fichaPrevia(minimo({ enlaceMapa: 'https://ejemplo.com' }), undefined, AHORA),
    ).not.toHaveProperty('enlaceMapa');
  });

  it('muestra la condición de la obra, como la tarjeta del sitio (AC1.7.12)', () => {
    const ficha = fichaPrevia(minimo({ condicion: 'OBRA_GRIS' }), undefined, AHORA);
    expect(tarjetaPrevia(ficha!)).toMatchObject({ condicion: 'OBRA_GRIS' });
  });
});

describe('camposQueSeTraducen', () => {
  it('avisa los textos cuyo inglés se traducirá al guardar', () => {
    const f = minimo({
      titulo: { es: 'Casa campestre', en: 'House in Rionegro' },
      descripcion: { es: 'Con lago', en: '' },
      acabados: { es: 'Madera', en: 'Wood' },
    });
    expect(camposQueSeTraducen(f, guardado)).toEqual(['Título', 'Descripción']);
  });

  it('sin cambios en español y con inglés guardado, no avisa nada', () => {
    const f = minimo({ titulo: { es: 'Casa en Rionegro', en: 'House in Rionegro' } });
    expect(camposQueSeTraducen(f, guardado)).toEqual([]);
  });
});
