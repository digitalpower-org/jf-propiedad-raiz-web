import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Filters, type PropertyFilters } from './Filters';

// Fija el comportamiento actual de la ubicación (departamento y municipio) del filtro del
// catálogo, para que el refactor que lo pasa a lib/consignment/locations no cambie lo que ve
// el usuario. Los nombres propios no se traducen: en es y en son los mismos.
// Referencias estables: el router y los parámetros reales no cambian entre renders, y si el
// simulacro devolviera objetos nuevos cada vez, un efecto que dependa de ellos entraría en bucle.
const pushState = vi.fn();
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
  usePathname: () => '/es/venta',
}));

beforeEach(() => {
  pushState.mockClear();
  vi.spyOn(window.history, 'pushState').mockImplementation(pushState);
});

afterEach(() => {
  navigation.searchParams = new URLSearchParams();
});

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

const DEPARTAMENTOS = [
  'Antioquia',
  'Cundinamarca',
  'Valle del Cauca',
  'Atlántico',
  'Santander',
  'Bolívar',
];

const MUNICIPIOS: Record<string, string[]> = {
  Antioquia: ['Medellín', 'Envigado', 'Itagüí', 'Bello', 'Sabaneta', 'Rionegro', 'Copacabana'],
  Cundinamarca: ['Bogotá', 'Soacha', 'Chía', 'Cajicá'],
  'Valle del Cauca': ['Cali', 'Palmira', 'Tuluá'],
  Atlántico: ['Barranquilla', 'Soledad'],
  Santander: ['Bucaramanga', 'Floridablanca'],
  Bolívar: ['Cartagena'],
};

const PLACEHOLDERS = {
  es: { departamento: 'Departamento', municipio: 'Municipio' },
  en: { departamento: 'Department', municipio: 'Municipality' },
} as const;

function renderFilters(locale: 'es' | 'en', initialFilters?: PropertyFilters) {
  return render(
    <Filters operacion="VENTA" locale={locale} {...(initialFilters ? { initialFilters } : {})} />,
  );
}

const selector = (etiqueta: string): HTMLSelectElement => {
  const control = screen.getByLabelText(etiqueta);
  if (!(control instanceof HTMLSelectElement)) throw new Error(`${etiqueta} no es un <select>`);
  return control;
};
const departamentoInput = (locale: 'es' | 'en') => selector(PLACEHOLDERS[locale].departamento);
const municipioInput = (locale: 'es' | 'en') => selector(PLACEHOLDERS[locale].municipio);
/** Opciones reales del selector, sin la primera vacía que hace de placeholder. */
const opciones = (control: HTMLSelectElement) =>
  [...control.options].filter((o) => o.value !== '').map((o) => o.textContent);
/** Texto de la opción elegida (el valor del tipo es el código, p. ej. CASA). */
const elegida = (control: HTMLSelectElement) => control.selectedOptions[0]?.textContent ?? '';

describe('Filters | ubicación', () => {
  it('sin departamento elegido, el municipio está deshabilitado', () => {
    renderFilters('es');
    expect(municipioInput('es')).toBeDisabled();
  });

  it.each(['es', 'en'] as const)('ofrece los 6 departamentos, en orden (%s)', (locale) => {
    renderFilters(locale);
    expect(opciones(departamentoInput(locale))).toEqual(DEPARTAMENTOS);
  });

  it.each(Object.entries(MUNICIPIOS))(
    'con %s ofrece sus municipios, en orden',
    (departamento, esperados) => {
      renderFilters('es', { departamento });
      expect(municipioInput('es')).toBeEnabled();
      expect(opciones(municipioInput('es'))).toEqual(esperados);
    },
  );

  it('en inglés los municipios llevan los mismos nombres', () => {
    renderFilters('en', { departamento: 'Antioquia' });
    expect(opciones(municipioInput('en'))).toEqual(MUNICIPIOS.Antioquia);
  });

  it('al elegir otro departamento se limpia el municipio', () => {
    renderFilters('es', { departamento: 'Antioquia', municipio: 'Medellín' });
    expect(municipioInput('es').value).toBe('Medellín');

    elegir(departamentoInput('es'), 'Bolívar');

    expect(departamentoInput('es').value).toBe('Bolívar');
    expect(municipioInput('es').value).toBe('');
  });

  it('un departamento desconocido no ofrece municipios', () => {
    renderFilters('es', { departamento: 'Narnia' });
    expect(opciones(municipioInput('es'))).toEqual([]);
  });

  it.each(['toString', 'constructor', '__proto__'])(
    'el departamento «%s» (p. ej. desde la URL) no rompe el filtro ni ofrece municipios',
    (departamento) => {
      expect(() => renderFilters('es', { departamento })).not.toThrow();
      expect(opciones(municipioInput('es'))).toEqual([]);
    },
  );
});

// US2.2: tipo de un solo valor (D28), sin «Solo destacadas», una única escritura de la URL y
// avisos que impiden las combinaciones que el backend rechaza (AC2.2.2, AC2.2.3).
const TIPOS = [
  'Casa',
  'Apartamento',
  'Lote Campestre',
  'Lote Urbano',
  'Finca',
  'Local Comercial',
  'Bodega',
  'Oficina',
];

const tipoInput = () => selector('Tipo de inmueble');
const botonAplicar = () => screen.getByRole('button', { name: 'Buscar' });
const elegir = (control: HTMLSelectElement, opcion: string) => {
  const valor = [...control.options].find((o) => o.textContent === opcion)?.value;
  if (valor === undefined) throw new Error(`No existe la opción ${opcion}`);
  fireEvent.change(control, { target: { value: valor } });
};
const escribir = (placeholder: string, valor: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: valor } });

describe('Filters | tipo de inmueble (un solo valor)', () => {
  it('ofrece los 8 tipos, en orden', () => {
    renderFilters('es');
    expect(opciones(tipoInput())).toEqual(TIPOS);
  });

  it('elegir otro tipo reemplaza al anterior, no se acumulan', () => {
    renderFilters('es');
    elegir(tipoInput(), 'Casa');
    expect(elegida(tipoInput())).toBe('Casa');
    elegir(tipoInput(), 'Finca');
    expect(elegida(tipoInput())).toBe('Finca');
  });

  it('una URL con lista de tipos muestra solo el primero', () => {
    navigation.searchParams = new URLSearchParams('tipo=FINCA,CASA');
    renderFilters('es');
    expect(elegida(tipoInput())).toBe('Finca');
  });

  it('«Buscar» escribe la URL una sola vez, con el tipo elegido', () => {
    renderFilters('es');
    elegir(tipoInput(), 'Casa');
    fireEvent.click(botonAplicar());
    expect(pushState).toHaveBeenCalledTimes(1);
    expect(pushState.mock.calls[0]?.[2]).toContain('tipo=CASA');
  });

  it('«Buscar» escribe también los filtros de frontend en la URL', () => {
    renderFilters('es');
    escribir('Dormitorios mín.', '2');
    fireEvent.click(botonAplicar());
    expect(pushState.mock.calls[0]?.[2]).toContain('dormitorios=2');
  });

  it.each([
    ['es', 'Solo destacadas'],
    ['en', 'Featured Only'],
  ] as const)('no ofrece la casilla de destacadas (%s)', (locale, texto) => {
    renderFilters(locale);
    expect(screen.queryByText(texto)).toBeNull();
  });
});

describe('Filters | avisos que impiden combinaciones inválidas (AC2.2.3)', () => {
  it('departamento sin municipio: avisa y deshabilita «Buscar»', () => {
    renderFilters('es');
    expect(botonAplicar()).toBeEnabled();
    elegir(departamentoInput('es'), 'Antioquia');
    expect(screen.getByText('Elige también el municipio.')).toBeInTheDocument();
    expect(botonAplicar()).toBeDisabled();

    elegir(municipioInput('es'), 'Medellín');
    expect(screen.queryByText('Elige también el municipio.')).toBeNull();
    expect(botonAplicar()).toBeEnabled();
  });

  it('el aviso de ubicación también sale en inglés', () => {
    renderFilters('en');
    elegir(departamentoInput('en'), 'Antioquia');
    expect(screen.getByText('Please choose a municipality too.')).toBeInTheDocument();
  });

  it('precio mínimo mayor que el máximo: avisa y deshabilita «Buscar»', () => {
    renderFilters('es');
    escribir('Mín', '900000000');
    escribir('Máx', '100000');
    expect(
      screen.getByText('El precio mínimo no puede ser mayor que el máximo.'),
    ).toBeInTheDocument();
    expect(botonAplicar()).toBeDisabled();

    escribir('Máx', '900000000');
    expect(botonAplicar()).toBeEnabled();
  });

  it('el precio no admite signo negativo al escribir', () => {
    renderFilters('es');
    escribir('Mín', '-5');
    expect((screen.getByPlaceholderText('Mín') as HTMLInputElement).value).not.toContain('-');
  });

  it('con una combinación inválida «Buscar» no escribe la URL', () => {
    renderFilters('es');
    elegir(departamentoInput('es'), 'Antioquia');
    fireEvent.click(botonAplicar());
    expect(pushState).not.toHaveBeenCalled();
  });
});

describe('Filters | limpiar', () => {
  it('«Limpiar» vacía también los campos numéricos de frontend', () => {
    renderFilters('es');
    const dormitorios = screen.getByPlaceholderText('Dormitorios mín.') as HTMLInputElement;
    escribir('Dormitorios mín.', '2');
    expect(dormitorios.value).toBe('2');

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar', exact: true }));
    expect(dormitorios.value).toBe('');
  });
});

describe('Filters | limpiar', () => {
  it('«Limpiar» escribe la ruta sin filtros', () => {
    renderFilters('es');
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(pushState).toHaveBeenCalledWith(null, '', window.location.pathname);
  });
});

describe('Filters | los números se escriben con el teclado', () => {
  it.each([
    ['Dormitorios mín.', '3', 'dormitorios=3'],
    ['Baños mín.', '2', 'banos=2'],
    ['Estrato', '4', 'estrato=4'],
    ['Área construida mín. (m²)', '80', 'areaMin=80'],
    ['Área de lote mín. (m²)', '300', 'areaLoteMin=300'],
    ['Parqueaderos mín.', '2', 'parqueaderos=2'],
  ])('%s acepta «%s» y lo escribe en la URL', (placeholder, valor, esperado) => {
    renderFilters('es');
    escribir(placeholder, valor);
    fireEvent.click(botonAplicar());
    expect(pushState.mock.calls[0]?.[2]).toContain(esperado);
  });

  it.each([
    'Dormitorios mín.',
    'Baños mín.',
    'Estrato',
    'Área construida mín. (m²)',
    'Área de lote mín. (m²)',
    'Parqueaderos mín.',
    'Mín',
    'Máx',
  ])('%s no admite letras', (placeholder) => {
    renderFilters('es');
    escribir(placeholder, 'abc');
    expect((screen.getByPlaceholderText(placeholder) as HTMLInputElement).value).toBe('');
  });

  it('el estrato no pasa de 6', () => {
    renderFilters('es');
    escribir('Estrato', '9');
    expect((screen.getByPlaceholderText('Estrato') as HTMLInputElement).value).toBe('');
  });

  it('el precio se muestra con separador de miles y la URL lleva el número entero', () => {
    renderFilters('es');
    escribir('Mín', '1500000');
    expect((screen.getByPlaceholderText('Mín') as HTMLInputElement).value).toBe('1.500.000');
    fireEvent.click(botonAplicar());
    expect(pushState.mock.calls[0]?.[2]).toContain('precioMin=1500000');
  });
});

// AC2.2.1: amenidades como chips; la tarjeta debe tenerlas todas.
const chip = (nombre: string) => screen.getByRole('checkbox', { name: nombre });

describe('Filters | amenidades', () => {
  it('ofrece las tres amenidades del catálogo en el idioma de la página', () => {
    renderFilters('en');
    const grupo = screen.getByRole('group', { name: 'Amenities' });
    expect(
      within(grupo)
        .getAllByRole('checkbox')
        .map((c) => c.closest('label')?.textContent),
    ).toEqual(['Pool', 'Sports court', 'Gym']);
  });

  it('las elegidas van a la URL en el orden del catálogo', () => {
    renderFilters('es');
    fireEvent.click(chip('Gimnasio'));
    fireEvent.click(chip('Piscina'));
    fireEvent.click(botonAplicar());
    expect(pushState.mock.calls[0]?.[2]).toContain('amenidades=PISCINA%2CGIMNASIO');
  });

  it('desmarcar una la quita de la URL', () => {
    renderFilters('es');
    fireEvent.click(chip('Cancha'));
    fireEvent.click(chip('Cancha'));
    fireEvent.click(botonAplicar());
    expect(pushState.mock.calls[0]?.[2]).not.toContain('amenidades');
  });

  it('las de la URL llegan marcadas y las desconocidas se ignoran', () => {
    navigation.searchParams = new URLSearchParams('amenidades=CANCHA,SAUNA');
    renderFilters('es');
    expect(chip('Cancha')).toBeChecked();
    expect(chip('Piscina')).not.toBeChecked();
  });

  it('con una amenidad elegida aparece «Limpiar todos», que las desmarca', () => {
    renderFilters('es');
    expect(screen.queryByRole('button', { name: 'Limpiar todos' })).toBeNull();
    fireEvent.click(chip('Piscina'));
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar todos' }));
    expect(chip('Piscina')).not.toBeChecked();
    expect(pushState).toHaveBeenCalledWith(null, '', window.location.pathname);
  });
});

describe('Filters | área de lote y parqueaderos desde la URL', () => {
  it('los valores de la URL llenan los campos', () => {
    navigation.searchParams = new URLSearchParams('areaLoteMin=500&parqueaderos=3');
    renderFilters('es');
    expect((screen.getByPlaceholderText('Área de lote mín. (m²)') as HTMLInputElement).value).toBe(
      '500',
    );
    expect((screen.getByPlaceholderText('Parqueaderos mín.') as HTMLInputElement).value).toBe('3');
  });
});
