import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { getRoute } from '@/i18n/routes';
import { HeroSearchForm } from './HeroSearchForm';

// Buscador del hero de la portada: la opción de «sin filtro» lleva una etiqueta corta («Todos»,
// «Todas», «All») porque la etiqueta del campo ya dice de qué es, ningún campo trae botón de
// limpiar y la operación siempre queda elegida (si no, Buscar llevaba a Proyectos sin avisar).
// Referencias estables en los simulacros de next/navigation, como en Filters.test.tsx.
const navigation = vi.hoisted(() => ({
  router: {
    push: vi.fn(),
    replace: () => {},
    refresh: () => {},
    back: () => {},
    forward: () => {},
  },
  searchParams: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => navigation.router,
  useSearchParams: () => navigation.searchParams,
  usePathname: () => '/es',
}));

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  navigation.router.push.mockClear();
});

const renderHero = (locale: 'es' | 'en') => render(<HeroSearchForm locale={locale} />);

// Los textos de la interfaz salen simulados (devuelven la clave), así que los campos se
// localizan por su id.
const campo = (id: string): HTMLSelectElement => {
  const control = document.getElementById(id);
  if (!(control instanceof HTMLSelectElement)) throw new Error(`${id} no es un <select>`);
  return control;
};
/** Texto de la opción elegida. */
const elegida = (id: string) => campo(id).selectedOptions[0]?.textContent ?? '';
const opciones = (id: string) => [...campo(id).options].map((option) => option.textContent);
const elegir = (id: string, texto: string) => {
  const valor = [...campo(id).options].find((o) => o.textContent === texto)?.value;
  if (valor === undefined) throw new Error(`No existe la opción ${texto}`);
  fireEvent.change(campo(id), { target: { value: valor } });
};
const buscar = () => fireEvent.submit(screen.getByRole('search'));
const destinoVenta = `${getRoute('sale', 'es')}?destacada=false`;
const destinoAlquiler = `${getRoute('rent', 'es')}?destacada=false`;

describe('HeroSearchForm | etiquetas de «sin filtro»', () => {
  it.each([
    ['es', 'Todos', 'Todas'],
    ['en', 'All', 'All'],
  ] as const)('en %s: tipo «%s» y ubicación «%s»', (locale, tipo, ubicacion) => {
    renderHero(locale);

    expect(elegida('hero-tipo')).toBe(tipo);
    expect(elegida('hero-ubicacion')).toBe(ubicacion);
  });

  it.each([
    ['es', 'Sin límite'],
    ['en', 'No Limit'],
  ] as const)('control: en %s el precio conserva «%s»', (locale, etiqueta) => {
    renderHero(locale);

    expect(elegida('hero-precio')).toBe(etiqueta);
  });

  it('control: las opciones de tipo, salvo la primera, no cambian', () => {
    renderHero('es');
    expect(opciones('hero-tipo').slice(1)).toEqual([
      'Casa',
      'Apartamento',
      'Lote Campestre',
      'Lote Urbano',
      'Finca',
      'Local Comercial',
      'Bodega',
      'Oficina',
    ]);
  });
});

describe('HeroSearchForm | sin botón de limpiar y con la operación siempre elegida', () => {
  it('ningún campo trae botón de limpiar: solo queda el de Buscar', () => {
    const { container } = renderHero('es');

    expect(container.querySelectorAll('button')).toHaveLength(1);
  });

  it('elegir de nuevo la operación activa no la deselecciona y Buscar sigue yendo a Venta', () => {
    renderHero('es');
    elegir('hero-operacion', 'Venta');

    expect(elegida('hero-operacion')).toBe('Venta');
    buscar();
    expect(navigation.router.push).toHaveBeenCalledWith(destinoVenta, { scroll: false });
  });

  it('control: buscar sin tocar nada va a Venta', () => {
    renderHero('es');
    buscar();

    expect(navigation.router.push).toHaveBeenCalledWith(destinoVenta, { scroll: false });
  });

  it('control: elegir Alquiler y buscar va a Alquiler', () => {
    renderHero('es');
    elegir('hero-operacion', 'Alquiler');
    buscar();

    expect(navigation.router.push).toHaveBeenCalledWith(destinoAlquiler, { scroll: false });
  });
});

// Proyectos sobre planos son pocos y confundían en el hero: solo se llega a ellos desde el
// menú y el footer.
describe('HeroSearchForm | sin Proyectos sobre planos', () => {
  it.each([
    ['es', ['Venta', 'Alquiler']],
    ['en', ['For Sale', 'For Rent']],
  ] as const)('en %s la operación ofrece solo venta y alquiler', (locale, esperadas) => {
    renderHero(locale);

    expect(opciones('hero-operacion')).toEqual(esperadas);
  });
});
