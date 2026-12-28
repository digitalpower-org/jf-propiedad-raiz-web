import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import es from '../../messages/es.json';
import {
  ACTUALIZACION_LEGAL,
  DOCUMENTOS_LEGALES,
  bloquesDeTexto,
  fechaTextoLegal,
  textoLegalBase,
} from './textos-legales';

const huella = (texto: object) =>
  createHash('sha256').update(JSON.stringify(texto)).digest('hex').slice(0, 12);

afterEach(() => vi.useRealTimers());

describe('textos legales', () => {
  it('la fecha no depende del día de la visita', () => {
    vi.useFakeTimers({ now: new Date('2030-01-01') });
    expect(fechaTextoLegal('terms', 'es')).toBe('6 de diciembre de 2026');
    expect(fechaTextoLegal('terms', 'en')).toBe('December 6, 2026');
  });

  // Si esto falla, cambió un texto legal: ponga la fecha del cambio en `ACTUALIZACION_LEGAL` y
  // actualice aquí la fecha y las huellas.
  it('cada texto conserva la fecha de su último cambio', () => {
    const estado = Object.entries(ACTUALIZACION_LEGAL).map(([texto, fecha]) => {
      const clave = texto as keyof typeof ACTUALIZACION_LEGAL;
      return `${clave} ${fecha} es:${huella(es[clave])} en:${huella(en[clave])}`;
    });
    expect(estado).toMatchInlineSnapshot(`
      [
        "privacy 2026-12-06 es:6d7a39a4564e en:11687bb3eea4",
        "dataProcessing 2026-12-06 es:ccc7b50cf31b en:17250bda5ab5",
        "terms 2026-12-06 es:db883d39d5b6 en:9ae9f0d3cbff",
      ]
    `);
  });

  it('un texto editado lleva la fecha de su guardado, en hora de Colombia', () => {
    expect(fechaTextoLegal('terms', 'es', '2026-12-29T03:00:00.000Z')).toBe(
      '28 de diciembre de 2026',
    );
  });

  it('separa párrafos y listas', () => {
    expect(bloquesDeTexto('Uno\n\nDos:\n- a\n- b\n\nTres - no es lista')).toEqual([
      { tipo: 'parrafo', texto: 'Uno' },
      { tipo: 'parrafo', texto: 'Dos:' },
      { tipo: 'lista', items: ['a', 'b'] },
      { tipo: 'parrafo', texto: 'Tres - no es lista' },
    ]);
    expect(bloquesDeTexto(' \n ')).toEqual([]);
  });

  it.each(DOCUMENTOS_LEGALES)(
    'el texto base de $documento está completo en los dos idiomas',
    (d) => {
      const base = textoLegalBase(d.base, es, en);
      expect(base).toMatchObject({ borrador: true, updatedAt: null });
      expect(base.secciones.length).toBeGreaterThan(4);
      for (const { cuerpo } of base.secciones) {
        expect(cuerpo.es).not.toBe('');
        expect(cuerpo.en).not.toBe('');
        expect(bloquesDeTexto(cuerpo.en!).length).toBe(bloquesDeTexto(cuerpo.es).length);
      }
    },
  );

  it('la política conserva el aviso de que los formularios no se almacenan, antes del contacto', () => {
    const { secciones } = textoLegalBase('dataProcessing', es, en);
    expect(secciones.at(-2)?.cuerpo.es).toBe(es.legal.formStorageNotice);
    expect(secciones.at(-1)?.id).toBe('contact');
  });
});
