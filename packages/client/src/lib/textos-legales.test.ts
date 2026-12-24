import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import es from '../../messages/es.json';
import { ACTUALIZACION_LEGAL, fechaTextoLegal } from './textos-legales';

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
});
