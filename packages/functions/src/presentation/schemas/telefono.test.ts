import { describe, expect, it } from 'vitest';

import { normalizarTelefono, TELEFONO_E164 } from './telefono';

describe('normalizarTelefono', () => {
  it.each([
    ['3001234567', '+573001234567'],
    ['300 123 4567', '+573001234567'],
    ['+573001234567', '+573001234567'],
    ['57 300 123 4567', '+573001234567'],
    ['+57 604 123 4567', '+576041234567'],
    ['6041234567', '6041234567'],
    ['300123456', '300123456'],
    ['30012345678', '30012345678'],
  ])('normaliza %s → %s', (entrada, esperado) => {
    expect(normalizarTelefono(entrada)).toBe(esperado);
  });
});

describe('TELEFONO_E164', () => {
  it('acepta E.164 válido', () => {
    expect(TELEFONO_E164.test('+573001234567')).toBe(true);
  });

  it('rechaza sin prefijo +', () => {
    expect(TELEFONO_E164.test('573001234567')).toBe(false);
  });

  it('rechaza cero inicial después del +', () => {
    expect(TELEFONO_E164.test('+073001234567')).toBe(false);
  });
});
