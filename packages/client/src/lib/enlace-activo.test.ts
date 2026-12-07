import { describe, expect, it } from 'vitest';
import { esEnlaceActivo } from './enlace-activo';

describe('esEnlaceActivo', () => {
  it('Inicio solo en la portada exacta', () => {
    expect(esEnlaceActivo('/es', '/es')).toBe(true);
    expect(esEnlaceActivo('/es/', '/es')).toBe(true);
    expect(esEnlaceActivo('/es/servicios', '/es')).toBe(false);
    expect(esEnlaceActivo('/en/sale', '/en')).toBe(false);
  });

  it('una sección se marca en su ruta y en sus subrutas', () => {
    expect(esEnlaceActivo('/es/servicios', '/es/servicios')).toBe(true);
    expect(esEnlaceActivo('/es/servicios/asesoria-legal', '/es/servicios')).toBe(true);
    expect(esEnlaceActivo('/en/services/legal-advisory', '/en/services')).toBe(true);
  });

  it('no confunde prefijos parecidos', () => {
    expect(esEnlaceActivo('/es/ventas-especiales', '/es/venta')).toBe(false);
    expect(esEnlaceActivo('/es/venta', '/es/servicios')).toBe(false);
  });

  it('ignora la barra final y la consulta', () => {
    expect(esEnlaceActivo('/es/venta/', '/es/venta')).toBe(true);
    expect(esEnlaceActivo('/es/venta?tipo=CASA', '/es/venta')).toBe(true);
  });

  it('sin pathname no marca nada', () => {
    expect(esEnlaceActivo(null, '/es')).toBe(false);
    expect(esEnlaceActivo('', '/es/venta')).toBe(false);
  });
});
