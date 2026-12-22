import { describe, expect, it } from 'vitest';

import { ApiError } from '../errors/api-error';
import { asegurarCondicionCompatible, CONDICIONES } from './condicion';

describe('asegurarCondicionCompatible', () => {
  it.each(CONDICIONES)('VENTA admite %s', (condicion) => {
    expect(asegurarCondicionCompatible({ operacion: 'VENTA', condicion })).toBeUndefined();
  });

  it.each(['A_ESTRENAR', 'USADO'] as const)('ALQUILER admite %s', (condicion) => {
    expect(asegurarCondicionCompatible({ operacion: 'ALQUILER', condicion })).toBeUndefined();
  });

  it.each(['OBRA_NEGRA', 'OBRA_GRIS'] as const)(
    'ALQUILER rechaza %s con VALIDATION_ERROR sobre condicion',
    (condicion) => {
      const intento = () => asegurarCondicionCompatible({ operacion: 'ALQUILER', condicion });

      expect(intento).toThrow(ApiError);
      try {
        intento();
      } catch (error) {
        expect(error).toMatchObject({
          code: 'VALIDATION_ERROR',
          details: [{ field: 'condicion', issue: expect.any(String) }],
        });
      }
    },
  );

  it('PROYECTO_SOBRE_PLANOS no rechaza una condición heredada', () => {
    expect(
      asegurarCondicionCompatible({ operacion: 'PROYECTO_SOBRE_PLANOS', condicion: 'OBRA_GRIS' }),
    ).toBeUndefined();
  });

  it('sin condición siempre es válido', () => {
    expect(asegurarCondicionCompatible({ operacion: 'ALQUILER' })).toBeUndefined();
  });
});
