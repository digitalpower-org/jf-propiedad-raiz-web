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

describe('FichaInmueble | proyecto con datos incompletos', () => {
  const proyecto = (datos: unknown) =>
    ({
      ...inmuebleSinDescripcion(),
      operacion: 'PROYECTO_SOBRE_PLANOS',
      proyecto: datos,
    }) as PropertyDetail;

  it.each([[{}], [{ etapa: { es: '', en: '' } }]])(
    'sin ningún dato (%j) no falla ni deja la sección vacía',
    (datos) => {
      render(<FichaInmueble property={proyecto(datos)} locale="es" />);
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
      expect(document.getElementById('project-title')).toBeNull();
    },
  );

  it('sin etapa muestra los demás datos, también con 0 unidades', () => {
    render(
      <FichaInmueble
        property={proyecto({ fechaEntregaEstimada: '2027-05', unidadesDisponibles: 0 })}
        locale="es"
      />,
    );
    const seccion = document.getElementById('project-title')?.closest('section');
    expect(seccion?.querySelectorAll('dt')).toHaveLength(2);
    expect(seccion?.textContent).toContain('2027-05');
    expect(seccion?.querySelectorAll('dd')[1]).toHaveTextContent('0');
  });

  it('la etapa sin inglés se muestra en español', () => {
    render(
      <FichaInmueble property={proyecto({ etapa: { es: 'Preventa', en: '' } })} locale="en" />,
    );
    expect(screen.getByText('Preventa')).toBeInTheDocument();
  });
});

describe('FichaInmueble | título sin inglés (AC0.4.5)', () => {
  it('en inglés muestra el título en español', () => {
    const property = {
      ...inmuebleSinDescripcion(),
      titulo: { es: 'Casa en Rionegro', en: '' },
    } as PropertyDetail;
    render(<FichaInmueble property={property} locale="en" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Casa en Rionegro');
  });
});

describe('FichaInmueble | enlace a Google Maps (AC2.4.12)', () => {
  const enlaceMapa = 'https://maps.app.goo.gl/AbCdEf123456';

  it('con enlace muestra la fila «Ver en el mapa», que abre Google Maps en otra pestaña', () => {
    render(<FichaInmueble property={{ ...inmuebleSinDescripcion(), enlaceMapa }} locale="es" />);
    const pin = screen.getByRole('link', { name: /Google Maps/ });
    expect(pin).toHaveAttribute('href', enlaceMapa);
    expect(pin).toHaveAttribute('target', '_blank');
    expect(pin).toHaveAttribute('rel', 'noopener noreferrer');
    expect(pin).toHaveTextContent('Ver en el mapa');
    expect(screen.getByRole('region', { name: 'Características' })).toContainElement(pin);
  });

  it('sin enlace la fila no aparece; el municipio sigue', () => {
    render(<FichaInmueble property={inmuebleSinDescripcion()} locale="es" />);
    expect(screen.queryByRole('link', { name: /Google Maps/ })).toBeNull();
    expect(screen.queryByText('Ver en el mapa')).toBeNull();
    expect(screen.getByText(/Rionegro, Antioquia/)).toBeInTheDocument();
  });
});
