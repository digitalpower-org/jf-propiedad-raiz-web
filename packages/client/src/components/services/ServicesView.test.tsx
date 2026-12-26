import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { setLocale } from '../../test/setup';
import { ServicesView, type ServicioTarjeta } from './ServicesView';

// US5.1: el índice de servicios pinta una tarjeta por cada servicio activo, en el orden recibido,
// con enlace a su detalle; sin servicios muestra un estado vacío y si el backend falla, un aviso
// propio. No hay formulario de cotización (AC5.1.4). Los textos de la prueba son de ejemplo.

vi.mock('next/link', () => ({
  default: ({ prefetch, children, ...resto }: ComponentProps<'a'> & { prefetch?: boolean }) => {
    void prefetch;
    return <a {...resto}>{children}</a>;
  },
}));

const servicios: ServicioTarjeta[] = [
  {
    slug: 'asesoria-legal',
    titulo: { es: 'Asesoría Legal', en: 'Legal Advisory' },
    resumen: { es: 'Resumen en español', en: 'Summary in English' },
  },
  // Sin resumen y sin traducción del título: en `en` debe verse el español (AC0.4.5).
  { slug: 'administracion', titulo: { es: 'Administración' } },
];

const titulosDeTarjeta = () =>
  within(screen.getByTestId('servicios-lista'))
    .getAllByRole('heading', { level: 2 })
    .map((el) => el.textContent);

beforeEach(() => {
  setLocale('es');
});

describe('ServicesView | tarjetas (AC5.1.1)', () => {
  it('muestra una tarjeta por servicio, en el orden recibido', () => {
    render(<ServicesView servicios={servicios} locale="es" />);

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(titulosDeTarjeta()).toEqual(['Asesoría Legal', 'Administración']);
  });

  it('cada tarjeta enlaza al detalle de su servicio en el idioma de la página', () => {
    const { container, unmount } = render(<ServicesView servicios={servicios} locale="es" />);
    expect(container.querySelector('a[href="/es/servicios/asesoria-legal"]')).not.toBeNull();
    expect(container.querySelector('a[href="/es/servicios/administracion"]')).not.toBeNull();
    unmount();

    setLocale('en');
    const ingles = render(<ServicesView servicios={servicios} locale="en" />);
    expect(ingles.container.querySelector('a[href="/en/services/asesoria-legal"]')).not.toBeNull();
  });

  it('muestra el resumen solo si existe, sin inventar uno', () => {
    render(<ServicesView servicios={servicios} locale="es" />);

    expect(screen.getAllByTestId('servicio-resumen')).toHaveLength(1);
    expect(screen.getByText('Resumen en español')).toBeInTheDocument();
  });

  it('en inglés usa la traducción y, si falta, el español', () => {
    setLocale('en');
    render(<ServicesView servicios={servicios} locale="en" />);

    expect(titulosDeTarjeta()).toEqual(['Legal Advisory', 'Administración']);
    expect(screen.getByText('Summary in English')).toBeInTheDocument();
  });

  it('no pinta una tarjeta cuyo título está vacío en todos los idiomas', () => {
    const conVacio: ServicioTarjeta[] = [...servicios, { slug: 'sin-titulo', titulo: { es: '' } }];
    render(<ServicesView servicios={conVacio} locale="es" />);

    expect(titulosDeTarjeta()).toEqual(['Asesoría Legal', 'Administración']);
  });
});

describe('ServicesView | foto principal (AC5.1.5)', () => {
  it('muestra la foto pequeña del servicio que la tiene y nada en el que no', () => {
    const portada = [640, 320].map((ancho) => ({ clave: `f-${ancho}.webp`, ancho }));
    const { container } = render(
      <ServicesView
        servicios={[{ slug: 'con-foto', titulo: { es: 'Con foto' }, portada }, ...servicios]}
        locale="es"
      />,
    );

    const fotos = container.querySelectorAll('li img');
    expect(fotos).toHaveLength(1);
    expect(fotos[0]).toHaveAttribute('src', expect.stringContaining('/derivados/foto/f-320.webp'));
    expect(fotos[0]).toHaveAttribute('alt', '');
    expect(fotos[0]?.closest('li')).toHaveTextContent('Con foto');
  });
});

describe('ServicesView | estados', () => {
  it('sin servicios muestra el estado vacío y mantiene el título de la página', () => {
    render(<ServicesView servicios={[]} locale="es" />);

    expect(screen.getByTestId('servicios-vacio')).not.toBeEmptyDOMElement();
    expect(screen.queryByTestId('servicios-lista')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  it('si el backend falla muestra un aviso propio, distinto del estado vacío', () => {
    render(<ServicesView servicios={[]} locale="es" noDisponible />);

    expect(screen.getByTestId('servicios-no-disponible')).not.toBeEmptyDOMElement();
    expect(screen.queryByTestId('servicios-vacio')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  it('control: con servicios no hay estado vacío ni aviso de fallo', () => {
    render(<ServicesView servicios={servicios} locale="es" />);

    expect(screen.queryByTestId('servicios-vacio')).toBeNull();
    expect(screen.queryByTestId('servicios-no-disponible')).toBeNull();
  });
});

describe('ServicesView | alcance (AC5.1.4)', () => {
  it('control: no hay formulario de cotización ni campos de entrada', () => {
    const { container } = render(<ServicesView servicios={servicios} locale="es" />);

    expect(container.querySelector('form, input, textarea, select')).toBeNull();
  });
});
