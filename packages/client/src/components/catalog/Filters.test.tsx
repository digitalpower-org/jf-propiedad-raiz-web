import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Filters, type PropertyFilters } from './Filters';

// Filtros del catálogo con Mantine (2026-12-09): ubicación en cascada, tipo con búsqueda, precio
// con dos extremos y «Más filtros» desplegable. Los nombres propios de la ubicación no se
// traducen: en es y en son los mismos.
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

function renderFilters(
  locale: 'es' | 'en',
  initialFilters?: PropertyFilters,
  operacion: 'VENTA' | 'ALQUILER' | 'PROYECTO_SOBRE_PLANOS' = 'VENTA',
) {
  return render(
    <Filters
      operacion={operacion}
      locale={locale}
      {...(initialFilters ? { initialFilters } : {})}
    />,
  );
}

const botonAplicar = () => screen.getByRole('button', { name: 'Buscar' });
const escribir = (placeholder: string, valor: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: valor } });
const urlEscrita = () => String(pushState.mock.calls[0]?.[2] ?? '');

/**
 * Opciones del desplegable abierto. Mantine deja montados los demás con `display: none`, y el
 * selector en cascada no enlaza su lista con `aria-controls`: se filtra por visibilidad.
 */
const opcionesAbiertas = () => {
  const abiertos = [...document.querySelectorAll<HTMLElement>('.mantine-Popover-dropdown')].filter(
    (d) => d.style.display !== 'none',
  );
  if (abiertos.length !== 1) throw new Error(`Desplegables abiertos: ${abiertos.length}`);
  return within(abiertos[0] as HTMLElement).getAllByRole('option', { hidden: true });
};
const textos = () => opcionesAbiertas().map((o) => o.textContent?.trim());
const abrir = (control: HTMLElement) => {
  fireEvent.click(control);
  fireEvent.focus(control);
  return textos();
};
const opcion = (nombre: string) => {
  const encontrada = opcionesAbiertas().find((o) => o.textContent?.trim() === nombre);
  if (!encontrada) throw new Error(`No existe la opción ${nombre}`);
  return encontrada;
};

const porId = (id: string) => {
  const control = document.getElementById(id);
  if (!(control instanceof HTMLInputElement)) throw new Error(`Falta #${id}`);
  return control;
};
const tipoInput = () => porId('filtro-tipo');
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- mismo control en es y en
const ubicacionInput = (_locale: 'es' | 'en' = 'es') => porId('filtro-ubicacion');

/** Elige departamento y municipio en el selector en cascada. */
const elegirUbicacion = (departamento: string, municipio: string) => {
  abrir(ubicacionInput());
  fireEvent.click(opcion(departamento));
  fireEvent.click(opcion(municipio));
};

describe('Filters | ubicación en cascada', () => {
  it.each(['es', 'en'] as const)('ofrece los 6 departamentos, en orden (%s)', (locale) => {
    renderFilters(locale);
    expect(abrir(ubicacionInput(locale))).toEqual(DEPARTAMENTOS);
  });

  it.each(Object.entries(MUNICIPIOS))(
    'al abrir %s ofrece sus municipios, en orden',
    (departamento, esperados) => {
      renderFilters('es');
      abrir(ubicacionInput());
      fireEvent.click(opcion(departamento));
      expect(textos().slice(DEPARTAMENTOS.length)).toEqual(esperados);
    },
  );

  it('elegir un municipio escribe departamento y municipio en la URL', () => {
    renderFilters('es');
    elegirUbicacion('Antioquia', 'Rionegro');
    expect(ubicacionInput().value).toBe('Antioquia / Rionegro');
    fireEvent.click(botonAplicar());
    expect(urlEscrita()).toContain('departamento=Antioquia');
    expect(urlEscrita()).toContain('municipio=Rionegro');
  });

  it('la ubicación de la URL llega elegida', () => {
    renderFilters('es', { departamento: 'Bolívar', municipio: 'Cartagena' });
    expect(ubicacionInput().value).toBe('Bolívar / Cartagena');
  });

  it.each(['Narnia', 'toString', 'constructor', '__proto__'])(
    'un departamento desconocido («%s», p. ej. desde la URL) no rompe el filtro',
    (departamento) => {
      expect(() => renderFilters('es', { departamento })).not.toThrow();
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

describe('Filters | tipo de inmueble (un solo valor)', () => {
  it('ofrece los 8 tipos, en orden', () => {
    renderFilters('es');
    expect(abrir(tipoInput())).toEqual(TIPOS);
  });

  it('elegir otro tipo reemplaza al anterior, no se acumulan', () => {
    renderFilters('es');
    abrir(tipoInput());
    fireEvent.click(opcion('Casa'));
    expect(tipoInput().value).toBe('Casa');
    abrir(tipoInput());
    fireEvent.click(opcion('Finca'));
    expect(tipoInput().value).toBe('Finca');
  });

  it('una URL con lista de tipos muestra solo el primero', () => {
    navigation.searchParams = new URLSearchParams('tipo=FINCA,CASA');
    renderFilters('es');
    expect(tipoInput().value).toBe('Finca');
  });

  it('«Buscar» escribe la URL una sola vez, con el tipo elegido', () => {
    renderFilters('es');
    abrir(tipoInput());
    fireEvent.click(opcion('Casa'));
    fireEvent.click(botonAplicar());
    expect(pushState).toHaveBeenCalledTimes(1);
    expect(urlEscrita()).toContain('tipo=CASA');
  });

  it('«Buscar» escribe también los filtros de frontend en la URL', () => {
    renderFilters('es');
    escribir('Dormitorios mín.', '2');
    fireEvent.click(botonAplicar());
    expect(urlEscrita()).toContain('dormitorios=2');
  });

  it.each([
    ['es', 'Solo destacadas'],
    ['en', 'Featured Only'],
  ] as const)('no ofrece la casilla de destacadas (%s)', (locale, texto) => {
    renderFilters(locale);
    expect(screen.queryByText(texto)).toBeNull();
  });
});

describe('Filters | precio', () => {
  const minimo = () => screen.getByRole('slider', { name: 'Precio mínimo' });
  const maximo = () => screen.getByRole('slider', { name: 'Precio máximo' });
  /** Mantine mueve el extremo enfocado: primero el foco, luego la tecla. */
  const mover = (extremo: HTMLElement, tecla: string) => {
    fireEvent.focus(extremo);
    fireEvent.keyDown(extremo, { key: tecla });
  };

  it('sin precio en la URL el rango es completo y dice «Cualquier precio»', () => {
    renderFilters('es');
    expect(screen.getByText('Cualquier precio')).toBeInTheDocument();
    expect(minimo()).toHaveAttribute('aria-valuenow', '0');
    expect(maximo()).toHaveAttribute('aria-valuenow', '3000000000');
  });

  it('el precio de la URL se muestra abreviado en millones', () => {
    navigation.searchParams = new URLSearchParams('precioMin=200000000&precioMax=1200000000');
    renderFilters('es');
    expect(screen.getByText('$ 200 M – $ 1.200 M')).toBeInTheDocument();
  });

  it('mover los extremos con el teclado escribe el rango en la URL', () => {
    renderFilters('es');
    mover(minimo(), 'ArrowRight');
    mover(maximo(), 'ArrowLeft');
    fireEvent.click(botonAplicar());
    expect(urlEscrita()).toContain('precioMin=10000000');
    expect(urlEscrita()).toContain('precioMax=2990000000');
  });

  it('el extremo derecho significa «sin tope»: no se escribe precioMax', () => {
    renderFilters('es');
    mover(minimo(), 'ArrowRight');
    fireEvent.click(botonAplicar());
    expect(urlEscrita()).not.toContain('precioMax');
  });

  it('en alquiler la escala es mensual (hasta $ 20 M)', () => {
    renderFilters('es', undefined, 'ALQUILER');
    expect(maximo()).toHaveAttribute('aria-valuenow', '20000000');
  });
});

describe('Filters | avisos que impiden combinaciones inválidas (AC2.2.3)', () => {
  it('departamento sin municipio (URL escrita a mano): avisa y deshabilita «Buscar»', () => {
    renderFilters('es', { departamento: 'Antioquia' });
    expect(screen.getByText('Elige también el municipio.')).toBeInTheDocument();
    expect(botonAplicar()).toBeDisabled();

    abrir(ubicacionInput());
    fireEvent.click(opcion('Antioquia'));
    fireEvent.click(opcion('Medellín'));
    expect(screen.queryByText('Elige también el municipio.')).toBeNull();
    expect(botonAplicar()).toBeEnabled();
  });

  it('el aviso de ubicación también sale en inglés', () => {
    renderFilters('en', { departamento: 'Antioquia' });
    expect(screen.getByText('Please choose a municipality too.')).toBeInTheDocument();
  });

  it('precio mínimo mayor que el máximo (URL escrita a mano): avisa y deshabilita «Buscar»', () => {
    navigation.searchParams = new URLSearchParams('precioMin=900000000&precioMax=100000');
    renderFilters('es');
    expect(
      screen.getByText('El precio mínimo no puede ser mayor que el máximo.'),
    ).toBeInTheDocument();
    expect(botonAplicar()).toBeDisabled();
  });

  it('con una combinación inválida «Buscar» no escribe la URL', () => {
    renderFilters('es', { departamento: 'Antioquia' });
    fireEvent.click(botonAplicar());
    expect(pushState).not.toHaveBeenCalled();
  });
});

describe('Filters | más filtros', () => {
  const boton = (nombre: string) => screen.getByRole('button', { name: new RegExp(nombre) });

  it('arranca cerrado y se despliega con «Más filtros»', () => {
    renderFilters('es');
    expect(boton('Más filtros')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(boton('Más filtros'));
    expect(boton('Menos filtros')).toHaveAttribute('aria-expanded', 'true');
  });

  it('con filtros avanzados en la URL arranca abierto y los cuenta', () => {
    navigation.searchParams = new URLSearchParams('dormitorios=2&amenidades=PISCINA');
    renderFilters('es');
    const menos = boton('Menos filtros');
    expect(menos).toHaveAttribute('aria-expanded', 'true');
    expect(menos).toHaveTextContent('2');
  });
});

describe('Filters | limpiar', () => {
  it('«Limpiar» vacía los campos y escribe la ruta sin filtros', () => {
    renderFilters('es');
    const dormitorios = screen.getByPlaceholderText('Dormitorios mín.') as HTMLInputElement;
    escribir('Dormitorios mín.', '2');
    expect(dormitorios.value).toBe('2');

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(dormitorios.value).toBe('');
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
    expect(urlEscrita()).toContain(esperado);
  });

  it.each([
    'Dormitorios mín.',
    'Baños mín.',
    'Estrato',
    'Área construida mín. (m²)',
    'Área de lote mín. (m²)',
    'Parqueaderos mín.',
  ])('%s no admite letras', (placeholder) => {
    renderFilters('es');
    escribir(placeholder, 'abc');
    expect((screen.getByPlaceholderText(placeholder) as HTMLInputElement).value).toBe('');
  });
});

// AC2.2.1: amenidades con búsqueda; la tarjeta debe tenerlas todas.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- mismo control en es y en
const amenidadesInput = (_etiqueta = 'Amenidades') => porId('filtro-amenidades');

describe('Filters | amenidades', () => {
  it('ofrece las tres amenidades del catálogo en el idioma de la página', () => {
    // Con un filtro avanzado en la URL el bloque arranca abierto (jsdom no completa la
    // transición de Collapse al abrirlo con el botón).
    navigation.searchParams = new URLSearchParams('dormitorios=1');
    renderFilters('en');
    expect(abrir(amenidadesInput('Amenities'))).toEqual(['Pool', 'Sports court', 'Gym']);
  });

  it('las elegidas van a la URL en el orden del catálogo', () => {
    navigation.searchParams = new URLSearchParams('dormitorios=1');
    renderFilters('es');
    abrir(amenidadesInput());
    fireEvent.click(opcion('Gimnasio'));
    fireEvent.click(opcion('Piscina'));
    fireEvent.click(botonAplicar());
    expect(urlEscrita()).toContain('amenidades=PISCINA%2CGIMNASIO');
  });

  it('las de la URL llegan elegidas y las desconocidas se ignoran', () => {
    navigation.searchParams = new URLSearchParams('amenidades=CANCHA,SAUNA');
    renderFilters('es');
    const campo = amenidadesInput().closest('.mantine-MultiSelect-root') as HTMLElement;
    expect(within(campo).getByText('Cancha')).toBeInTheDocument();
    expect(within(campo).queryByText('Piscina')).toBeNull();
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

describe('Filters | condición de la obra (AC1.7.12)', () => {
  const condicionInput = () => porId('filtro-condicion');

  it('en venta ofrece las cuatro condiciones, en el orden de la obra', () => {
    renderFilters('es');
    expect(abrir(condicionInput())).toEqual(['Obra negra', 'Obra gris', 'A estrenar', 'Usado']);
  });

  it('en alquiler ofrece solo «A estrenar» y «Usado»', () => {
    renderFilters('es', undefined, 'ALQUILER');
    expect(abrir(condicionInput())).toEqual(['A estrenar', 'Usado']);
  });

  it('en proyectos no aparece', () => {
    renderFilters('es', undefined, 'PROYECTO_SOBRE_PLANOS');
    expect(document.getElementById('filtro-condicion')).toBeNull();
  });

  it('en inglés usa los nombres en inglés', () => {
    renderFilters('en');
    expect(abrir(condicionInput())).toEqual([
      'Shell construction',
      'Unfinished interior',
      'Brand new',
      'Pre-owned',
    ]);
  });

  it('«Buscar» escribe la condición elegida en la URL', () => {
    renderFilters('es');
    abrir(condicionInput());
    fireEvent.click(opcion('Obra gris'));
    fireEvent.click(botonAplicar());
    expect(urlEscrita()).toContain('condicion=OBRA_GRIS');
  });

  it('una URL con obra gris en alquiler deja el selector vacío', () => {
    navigation.searchParams = new URLSearchParams('condicion=OBRA_GRIS');
    renderFilters('es', undefined, 'ALQUILER');
    expect(condicionInput().value).toBe('');
  });
});
