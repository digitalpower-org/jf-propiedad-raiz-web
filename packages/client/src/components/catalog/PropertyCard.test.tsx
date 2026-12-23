import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PropertyCard } from '@jf/shared-types';
import es from '../../../messages/es.json';
import en from '../../../messages/en.json';
import { setLocale } from '../../test/setup';
import {
  PropertyCardComponent,
  SIZES_TARJETA_CATALOGO,
  SIZES_TARJETA_DESTACADAS,
} from './PropertyCard';

const NOW = new Date('2026-11-16T12:00:00.000Z');
const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

const makeProperty = (createdAt: string): PropertyCard => ({
  id: 'p1',
  codigo: 'JF-0001',
  slug: 'apartamento-en-venta-en-quinta-JF-0001',
  operacion: 'VENTA',
  tipo: 'APARTAMENTO',
  titulo: { es: 'Apartamento en Venta en Quinta', en: 'Apartment for Sale in Quinta' },
  precio: 150000000,
  departamento: 'Antioquia',
  municipio: 'Medellín',
  destacada: false,
  createdAt,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  setLocale('es');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('AC1.11.1 | la tarjeta muestra «Nuevo» si es reciente', () => {
  it('con un inmueble de 9 días muestra la insignia en español', () => {
    render(<PropertyCardComponent property={makeProperty(daysAgo(9))} locale="es" />);
    expect(screen.getByText('Nuevo')).toBeInTheDocument();
  });

  it('en inglés muestra «New»', () => {
    setLocale('en');
    render(<PropertyCardComponent property={makeProperty(daysAgo(9))} locale="en" />);
    expect(screen.getByText('New')).toBeInTheDocument();
  });
});

describe('AC1.11.2 | con 30 días o más no se muestra', () => {
  it('con exactamente 30 días no muestra la insignia', () => {
    render(<PropertyCardComponent property={makeProperty(daysAgo(30))} locale="es" />);
    expect(screen.queryByText('Nuevo')).not.toBeInTheDocument();
  });

  it('con 45 días no muestra la insignia', () => {
    render(<PropertyCardComponent property={makeProperty(daysAgo(45))} locale="es" />);
    expect(screen.queryByText('Nuevo')).not.toBeInTheDocument();
  });
});

describe('AC1.11.3 | NEW_FLAG_DAYS configura el cálculo en la tarjeta', () => {
  it('con NEW_FLAG_DAYS=7 un inmueble de 9 días ya no es nuevo', () => {
    vi.stubEnv('NEW_FLAG_DAYS', '7');
    render(<PropertyCardComponent property={makeProperty(daysAgo(9))} locale="es" />);
    expect(screen.queryByText('Nuevo')).not.toBeInTheDocument();
  });

  it('con NEW_FLAG_DAYS=60 un inmueble de 45 días sigue siendo nuevo', () => {
    vi.stubEnv('NEW_FLAG_DAYS', '60');
    render(<PropertyCardComponent property={makeProperty(daysAgo(45))} locale="es" />);
    expect(screen.getByText('Nuevo')).toBeInTheDocument();
  });
});

describe('textos de la insignia', () => {
  it('es.json y en.json traen property.newBadge', () => {
    expect(es.property.newBadge).toBe('Nuevo');
    expect(en.property.newBadge).toBe('New');
  });
});

describe('características en la tarjeta', () => {
  const completa: PropertyCard = {
    ...makeProperty(daysAgo(45)),
    areaConstruida: 120,
    dormitorios: 3,
    banos: 2,
    estrato: 4,
  };

  it.each([
    ['areaConstruida', 'Área construida', '120 m²'],
    ['dormitorios', 'Habitaciones', '3'],
    ['banos', 'Baños', '2'],
    ['estrato', 'Estrato', '4'],
  ])('%s muestra icono, valor y nombre', (clave, nombre, valor) => {
    const { container } = render(<PropertyCardComponent property={completa} locale="es" />);
    const item = container.querySelector(`[data-spec="${clave}"]`);
    expect(item?.querySelector('dt')).toHaveTextContent(nombre);
    expect(item?.querySelector('dd')).toHaveTextContent(valor);
    expect(item?.querySelector('svg')).toHaveAttribute('viewBox', '0 0 256 256');
  });

  it('van entre el título y el precio', () => {
    const { container } = render(<PropertyCardComponent property={completa} locale="es" />);
    const titulo = screen.getByRole('heading', { level: 3 });
    const lista = container.querySelector('dl')!;
    const precio = screen.getByText(/150\.000\.000/);
    expect(titulo.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lista.compareDocumentPosition(precio) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('un valor en cero o ausente no se muestra', () => {
    const { container } = render(
      <PropertyCardComponent
        property={{ ...makeProperty(daysAgo(45)), dormitorios: 0 }}
        locale="es"
      />,
    );
    expect(container.querySelector('[data-spec]')).not.toBeInTheDocument();
  });
});

describe('PropertyCard | URL pública de la portada', () => {
  it('la portada sale del dominio de medios, en derivados/foto/', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://media.test');
    const conPortada: PropertyCard = {
      ...makeProperty(daysAgo(60)),
      portada: [
        { clave: 'abc-320.webp', ancho: 320, alto: 240 },
        { clave: 'abc-640.webp', ancho: 640, alto: 480 },
      ],
    };
    render(<PropertyCardComponent property={conPortada} locale="es" />);
    expect(screen.getByRole('img', { name: conPortada.titulo.es })).toHaveAttribute(
      'src',
      'https://media.test/derivados/foto/abc-640.webp',
    );
  });
});

// AC7.3.1/AC7.3.10: la portada declara srcset con sus derivados; con `images.unoptimized`
// next/image no lo emite, así que la tarjeta usa <img> nativo.
describe('PropertyCard | srcset de la portada', () => {
  const portada = [
    { clave: 'p-2048.webp', ancho: 2048, alto: 1536 },
    { clave: 'p-320.webp', ancho: 320, alto: 240 },
    { clave: 'p-1280.webp', ancho: 1280, alto: 960 },
    { clave: 'p-640.webp', ancho: 640, alto: 480 },
  ];
  const conPortada = (): PropertyCard => ({ ...makeProperty(daysAgo(60)), portada });
  const imagen = () => screen.getByRole('img', { name: 'Apartamento en Venta en Quinta' });

  it('src de 640 sin depender del orden, srcset con los 4 derivados y medidas', () => {
    render(<PropertyCardComponent property={conPortada()} locale="es" />);
    const img = imagen();
    expect(img.getAttribute('src')).toMatch(/p-640\.webp$/);
    const srcset = img.getAttribute('srcset') ?? '';
    for (const ancho of [320, 640, 1280, 2048]) {
      expect(srcset).toContain(`p-${ancho}.webp ${ancho}w`);
    }
    expect(img).toHaveAttribute('width', '640');
    expect(img).toHaveAttribute('height', '480');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
  });

  it('sizes por defecto sigue la rejilla del catálogo (1/2/3/4 columnas)', () => {
    render(<PropertyCardComponent property={conPortada()} locale="es" />);
    expect(imagen()).toHaveAttribute('sizes', SIZES_TARJETA_CATALOGO);
    expect(SIZES_TARJETA_CATALOGO).toContain('(min-width: 1024px) 33vw');
  });

  it('acepta sizes propio (destacadas en la portada: 4 columnas desde 1024)', () => {
    render(
      <PropertyCardComponent
        property={conPortada()}
        locale="es"
        sizes={SIZES_TARJETA_DESTACADAS}
      />,
    );
    expect(imagen()).toHaveAttribute('sizes', SIZES_TARJETA_DESTACADAS);
    expect(SIZES_TARJETA_DESTACADAS).toContain('(min-width: 1024px) 25vw');
  });

  it('sin portada muestra el marcador y ninguna imagen', () => {
    render(<PropertyCardComponent property={makeProperty(daysAgo(60))} locale="es" />);
    expect(screen.queryByRole('img', { name: 'Apartamento en Venta en Quinta' })).toBeNull();
  });
});

describe('PropertyCard | la foto abre la ficha', () => {
  it('la foto enlaza al mismo detalle que «Ver detalle», fuera del orden de tabulación', () => {
    const property: PropertyCard = {
      ...makeProperty(daysAgo(60)),
      portada: [{ clave: 'p-640.webp', ancho: 640, alto: 480 }],
    };
    render(<PropertyCardComponent property={property} locale="es" />);
    const enlaceFoto = screen.getByRole('img', { name: property.titulo.es }).closest('a');
    const detalle = `/es/propiedad/${property.slug}`;
    expect(enlaceFoto).toHaveAttribute('href', detalle);
    expect(enlaceFoto).toHaveAttribute('tabindex', '-1');
    // Dos enlaces a la ficha: la foto y el botón «Ver detalle».
    expect(
      screen.getAllByRole('link').filter((a) => a.getAttribute('href') === detalle),
    ).toHaveLength(2);
  });

  it('sin foto, el marcador de posición también abre la ficha', () => {
    const { container } = render(
      <PropertyCardComponent property={makeProperty(daysAgo(60))} locale="es" />,
    );
    expect(
      container.querySelectorAll('a[href="/es/propiedad/apartamento-en-venta-en-quinta-JF-0001"]'),
    ).toHaveLength(2);
  });
});

describe('AC0.4.5 | título sin inglés', () => {
  it('en inglés la tarjeta muestra el título en español', () => {
    setLocale('en');
    const property = { ...makeProperty(daysAgo(1)), titulo: { es: 'Casa en Rionegro', en: '' } };
    render(<PropertyCardComponent property={property} locale="en" />);
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Casa en Rionegro');
  });
});

describe('AC2.4.1 | el área se escribe con el formato del idioma, igual que en la ficha', () => {
  const inmueble = { ...makeProperty(daysAgo(30)), areaConstruida: 1062.5 };

  it('en español: coma decimal y punto de miles', () => {
    render(<PropertyCardComponent property={inmueble} locale="es" />);
    expect(screen.getByText('1.062,5 m²')).toBeInTheDocument();
  });

  it('en inglés: punto decimal y coma de miles', () => {
    setLocale('en');
    render(<PropertyCardComponent property={inmueble} locale="en" />);
    expect(screen.getByText('1,062.5 m²')).toBeInTheDocument();
  });
});
