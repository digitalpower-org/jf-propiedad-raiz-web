import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PropertySpecs } from './PropertySpecs';
import type { PropertyDetail } from '@jf/shared-types';
import { setLocale } from '../../test/setup';

const mockProperty = {
  areaConstruida: 280,
  areaLote: 1200,
  dormitorios: 4,
  banos: 3,
  parqueaderos: 2,
  estrato: 5,
  antiguedad: '10',
  administracion: '450000',
  predial: '2500000',
  acabados: {
    es: 'Pisos en porcelanato, cocina integral',
    en: 'Porcelain floors, integral kitchen',
  },
} as const;

describe('PropertySpecs', () => {
  beforeEach(() => {
    setLocale('es');
  });

  it('no pone título visible; la sección se llama «Características» para lectores de pantalla', () => {
    render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Características' })).toBeInTheDocument();
  });

  it.each([
    'areaConstruida',
    'areaLote',
    'dormitorios',
    'banos',
    'parqueaderos',
    'estrato',
    'antiguedad',
    'administracion',
    'predial',
    'acabados',
  ])('%s se puede enfocar y lleva un icono de Phosphor', (clave) => {
    const { container } = render(<PropertySpecs property={mockProperty} locale="es" />);
    const item = container.querySelector(`[data-spec="${clave}"]`);
    expect(item).toHaveAttribute('tabindex', '0');
    expect(item?.querySelector('svg')).toHaveAttribute('viewBox', '0 0 256 256');
    expect(item?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('en inglés la antigüedad usa «years»', () => {
    setLocale('en');
    const { container } = render(<PropertySpecs property={mockProperty} locale="en" />);
    expect(container.textContent).toContain('10 years');
  });

  it('renderiza área construida con unidad m²', () => {
    const { container } = render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(container.textContent).toContain('280 m²');
  });

  it('renderiza área de lote con unidad m²', () => {
    const { container } = render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(container.textContent).toContain('1.200 m²');
  });

  it('renderiza dormitorios', () => {
    render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(screen.getByText('4')).toBeInTheDocument();
  });

  it('renderiza baños', () => {
    render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('renderiza parqueaderos', () => {
    render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('renderiza estrato', () => {
    render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('renderiza antigüedad con unidad años', () => {
    const { container } = render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(container.textContent).toContain('10 años');
  });

  it('renderiza administración formateada en COP', () => {
    render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(screen.getByText(/\$ 450\.000/)).toBeInTheDocument();
  });

  it('renderiza predial formateado en COP', () => {
    render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(screen.getByText(/\$ 2\.500\.000/)).toBeInTheDocument();
  });

  it('renderiza acabados', () => {
    render(<PropertySpecs property={mockProperty} locale="es" />);
    expect(screen.getByText('Pisos en porcelanato, cocina integral')).toBeInTheDocument();
  });

  it('omite campos undefined', () => {
    const partialProperty = { ...mockProperty, areaLote: undefined, parqueaderos: undefined };
    const { container } = render(<PropertySpecs property={partialProperty} locale="es" />);
    expect(container.textContent).not.toContain('1.200 m²');
    expect(screen.queryByText('2')).not.toBeInTheDocument();
  });

  it('usa inglés cuando locale es en', () => {
    setLocale('en');
    render(<PropertySpecs property={mockProperty} locale="en" />);
    expect(screen.getByText('Built Area')).toBeInTheDocument();
    expect(screen.getByText('Lot Area')).toBeInTheDocument();
    expect(screen.getByText('Bedrooms')).toBeInTheDocument();
    expect(screen.getByText('Bathrooms')).toBeInTheDocument();
    expect(screen.getByText('Parking')).toBeInTheDocument();
    expect(screen.getByText('Stratum')).toBeInTheDocument();
    expect(screen.getByText('Age')).toBeInTheDocument();
    expect(screen.getByText('Admin Fee')).toBeInTheDocument();
    expect(screen.getByText('Property Tax')).toBeInTheDocument();
    expect(screen.getByText('Finishes')).toBeInTheDocument();
  });
});

describe('antigüedad calculada desde el año de construcción', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['es', '2018', '8 años'],
    ['es', '2025', '1 año'],
    ['es', '2026', 'Menos de 1 año'],
    ['en', '2018', '8 years'],
    ['en', '2025', '1 year'],
    ['en', '2026', 'Less than 1 year'],
    ['es', '10', '10 años'],
    ['es', '2028', '2028'],
    ['es', 'A estrenar', 'A estrenar'],
  ] as const)('(%s) «%s» se muestra como «%s»', (locale, antiguedad, esperado) => {
    setLocale(locale);
    const { container } = render(
      <PropertySpecs property={{ ...mockProperty, antiguedad }} locale={locale} />,
    );
    expect(container.querySelector('[data-spec="antiguedad"] dd')?.textContent).toBe(esperado);
  });
});

describe('PropertySpecs | amenidades, cuartos útiles y acabados (AC2.4.2)', () => {
  const pintar = (extra: Partial<PropertyDetail>, locale: 'es' | 'en' = 'es') => {
    setLocale(locale);
    const { container } = render(
      <PropertySpecs property={{ ...mockProperty, ...extra } as PropertyDetail} locale={locale} />,
    );
    return (clave: string) => container.querySelector(`[data-spec="${clave}"]`);
  };

  it.each([
    ['es', 'AmenidadesPiscina, Gimnasio'],
    ['en', 'AmenitiesPool, Gym'],
  ] as const)('(%s) muestra las amenidades por su nombre', (locale, esperado) => {
    const item = pintar({ amenidades: ['GIMNASIO', 'PISCINA'] }, locale)('amenidades');
    expect(item?.textContent).toBe(esperado);
    expect(item?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('sin amenidades no hay fila', () => {
    expect(pintar({ amenidades: [] })('amenidades')).toBeNull();
    expect(pintar({ amenidades: undefined } as Partial<PropertyDetail>)('amenidades')).toBeNull();
  });

  it.each([
    ['es', 'Cuartos útiles2'],
    ['en', 'Storage rooms2'],
  ] as const)('(%s) muestra los cuartos útiles', (locale, esperado) => {
    expect(pintar({ deposito: 2 }, locale)('deposito')?.textContent).toBe(esperado);
  });

  it('acabados vacíos no dejan una fila en blanco', () => {
    expect(pintar({ acabados: { es: '', en: '' } })('acabados')).toBeNull();
  });

  it('acabados sin inglés muestran el español', () => {
    const item = pintar({ acabados: { es: 'Madera', en: '' } }, 'en')('acabados');
    expect(item?.textContent).toContain('Madera');
  });
});
