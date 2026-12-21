import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PropertyDetail } from '@jf/shared-types';

import { FichaInmueble } from './FichaInmueble';

vi.mock('./PropertyGallery', () => ({ PropertyGallery: () => null }));
vi.mock('./PropertyStickySidebar', () => ({ PropertyStickySidebar: () => null }));

function inmuebleSinDescripcion(): PropertyDetail {
  return {
    id: 'efd36116-523c-4c20-9b91-0c7fc0b6737f',
    codigo: 'JF-0001',
    slug: 'hermosa-casa-en-rionegro-JF-0001',
    status: 'ACTIVE',
    operacion: 'ALQUILER',
    tipo: 'CASA',
    titulo: { es: 'hermosa casa en rionegro', en: 'beautiful house in Rionegro' },
    precio: 123000000,
    departamento: 'Antioquia',
    municipio: 'Rionegro',
    createdAt: '2026-12-13T13:13:49.730Z',
    updatedAt: '2026-12-19T17:47:34.044Z',
    destacada: true,
    amenidades: [],
    puntosInteres: [],
    fotos: [],
  } as unknown as PropertyDetail;
}

describe('FichaInmueble | inmueble sin descripción', () => {
  it('se muestra sin fallar y sin la sección de descripción', () => {
    render(<FichaInmueble property={inmuebleSinDescripcion()} locale="es" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('hermosa casa en rionegro');
    expect(document.getElementById('description-title')).toBeNull();
  });
});
