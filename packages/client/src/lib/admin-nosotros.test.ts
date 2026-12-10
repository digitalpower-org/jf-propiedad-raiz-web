import { describe, expect, it } from 'vitest';
import {
  aCuerpoNosotros,
  desdeAbout,
  mover,
  traduccionesPendientes,
  validarNosotros,
  type AboutAdmin,
} from './admin-nosotros';

const FOTO = { derivados: [{ clave: 'e1-640.webp', ancho: 640, alto: 640 }] };

const ABOUT: AboutAdmin = {
  titulo: { es: 'JF', en: 'JF', autoTranslate: true },
  extracto: { es: 'Extracto', en: 'Excerpt' },
  secciones: [
    { id: 's1', titulo: { es: 'Misión', en: 'Mission' }, cuerpo: { es: 'Uno', en: 'One' } },
    { id: 's2', titulo: { es: 'Visión', en: 'Vision' }, cuerpo: { es: 'Dos', en: 'Two' } },
  ],
  equipo: [
    {
      id: 'e1',
      nombre: 'Juan',
      cargo: { es: 'Gerente', en: 'Manager', autoTranslate: false },
      foto: FOTO,
    },
  ],
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('desdeAbout', () => {
  it('toma solo el español y conserva ids y foto', () => {
    expect(desdeAbout(ABOUT)).toEqual({
      titulo: 'JF',
      extracto: 'Extracto',
      secciones: [
        { id: 's1', titulo: 'Misión', cuerpo: 'Uno' },
        { id: 's2', titulo: 'Visión', cuerpo: 'Dos' },
      ],
      equipo: [{ id: 'e1', nombre: 'Juan', cargo: 'Gerente', descripcion: '', foto: FOTO }],
    });
  });
});

describe('aCuerpoNosotros', () => {
  it('sin cambios reenvía el inglés guardado y el interruptor, para no volver a traducir', () => {
    const cuerpo = aCuerpoNosotros(desdeAbout(ABOUT), ABOUT);
    expect(cuerpo.titulo).toEqual({ es: 'JF', en: 'JF', autoTranslate: true });
    expect(cuerpo.extracto).toEqual({ es: 'Extracto', en: 'Excerpt' });
    expect(cuerpo.equipo[0]).toEqual({
      id: 'e1',
      nombre: 'Juan',
      cargo: { es: 'Gerente', en: 'Manager', autoTranslate: false },
      foto: FOTO,
    });
  });

  it('AC0.5.6 | un campo «Pendiente» no reenvía su inglés viejo, así el backend lo reintenta', () => {
    const pendiente: AboutAdmin = {
      ...ABOUT,
      extracto: { es: 'Extracto', en: 'Old excerpt', enPendiente: true },
    };
    expect(aCuerpoNosotros(desdeAbout(pendiente), pendiente).extracto).toEqual({ es: 'Extracto' });
  });

  it('si el español cambió no envía `en`, así el backend lo traduce', () => {
    const form = { ...desdeAbout(ABOUT), extracto: 'Nuevo extracto' };
    expect(aCuerpoNosotros(form, ABOUT).extracto).toEqual({ es: 'Nuevo extracto' });
  });

  it('reordenar compara por id: no fuerza traducciones', () => {
    const form = desdeAbout(ABOUT);
    const cuerpo = aCuerpoNosotros({ ...form, secciones: mover(form.secciones, 0, 1) }, ABOUT);
    expect(cuerpo.secciones.map((s) => s.id)).toEqual(['s2', 's1']);
    expect(cuerpo.secciones[0]!.titulo).toEqual({ es: 'Visión', en: 'Vision' });
  });

  it('un elemento nuevo va sin inglés y una descripción vacía se omite', () => {
    const form = desdeAbout(ABOUT);
    const cuerpo = aCuerpoNosotros(
      {
        ...form,
        equipo: [
          ...form.equipo,
          { id: 'n1', nombre: ' Ana ', cargo: 'Asesora', descripcion: '  ' },
        ],
      },
      ABOUT,
    );
    expect(cuerpo.equipo[1]).toEqual({ id: 'n1', nombre: 'Ana', cargo: { es: 'Asesora' } });
  });
});

describe('validarNosotros', () => {
  it('exige título, extracto ≤ 500 y campos de cada elemento', () => {
    const errores = validarNosotros({
      titulo: ' ',
      extracto: 'x'.repeat(501),
      secciones: [{ id: 's', titulo: '', cuerpo: '' }],
      equipo: [{ id: 'e', nombre: '', cargo: '', descripcion: '' }],
    });
    expect(Object.keys(errores).sort()).toEqual([
      'equipo.0.cargo',
      'equipo.0.nombre',
      'extracto',
      'secciones.0.cuerpo',
      'secciones.0.titulo',
      'titulo',
    ]);
    expect(errores.extracto).toMatch(/500/);
  });

  it('acepta un documento completo y exactamente 500 caracteres', () => {
    expect(validarNosotros({ ...desdeAbout(ABOUT), extracto: 'x'.repeat(500) })).toEqual({});
  });
});

describe('mover y traduccionesPendientes', () => {
  it('mover fuera de rango no cambia el orden', () => {
    expect(mover([1, 2], 0, -1)).toEqual([1, 2]);
    expect(mover([1, 2], 1, 1)).toEqual([1, 2]);
  });

  it('cuenta los campos con enPendiente', () => {
    expect(traduccionesPendientes(ABOUT)).toBe(0);
    expect(
      traduccionesPendientes({ ...ABOUT, extracto: { es: 'x', en: '', enPendiente: true } }),
    ).toBe(1);
  });
});
