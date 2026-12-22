import { describe, expect, it } from 'vitest';
import { etiquetaOperacion } from './property-card-utils';

describe('etiquetaOperacion | condición de la obra (AC1.7.12)', () => {
  it('añade la condición tras la operación', () => {
    expect(etiquetaOperacion({ operacion: 'VENTA', condicion: 'OBRA_GRIS' }, 'es')).toBe(
      'Venta · Obra gris',
    );
    expect(etiquetaOperacion({ operacion: 'ALQUILER', condicion: 'A_ESTRENAR' }, 'en')).toBe(
      'For Rent · Brand new',
    );
  });

  it('sin condición muestra solo la operación', () => {
    expect(etiquetaOperacion({ operacion: 'VENTA' }, 'es')).toBe('Venta');
  });

  it('en un proyecto no muestra la condición', () => {
    expect(
      etiquetaOperacion({ operacion: 'PROYECTO_SOBRE_PLANOS', condicion: 'OBRA_GRIS' }, 'es'),
    ).toBe('Proyecto');
  });
});
