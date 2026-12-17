import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PanoramaViewer } from './PanoramaViewer';
import type { Panorama, DerivadoImagen } from '@jf/shared-types';
import { setLocale } from '../../test/setup';

// Pannellum se registra en window al importarse; aquí el módulo no hace nada y cada prueba pone su
// propio window.pannellum.
vi.mock('pannellum', () => ({}));

const createMockDerivados = (): DerivadoImagen[] => [
  { clave: 'propiedades/JF-0001/panorama1-320.webp', ancho: 320, alto: 160 },
  { clave: 'propiedades/JF-0001/panorama1-1024.webp', ancho: 1024, alto: 512 },
  { clave: 'propiedades/JF-0001/panorama1-4096.webp', ancho: 4096, alto: 2048 },
];

const mockPanoramas: Panorama[] = [
  { derivados: createMockDerivados() },
  { derivados: createMockDerivados() },
];

describe('PanoramaViewer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setLocale('es');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renderiza título de sección', () => {
    render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
    expect(screen.getByText('Tour virtual 360°')).toBeInTheDocument();
  });

  it('renderiza una card por panorama', () => {
    render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(2);
  });

  it('AC7.3.7 | la tarjeta solo descarga una miniatura liviana, no la panorámica', () => {
    const { container } = render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
    const miniaturas = screen.getAllByTestId('miniatura-360');
    expect(miniaturas).toHaveLength(2);
    expect(miniaturas[0]).toHaveAttribute('src', expect.stringMatching(/panorama1-1024\.webp$/));
    expect(miniaturas[0]).toHaveAttribute('loading', 'lazy');
    expect(container.innerHTML).not.toMatch(/panorama1-4096\.webp/);
  });

  it('sin derivados muestra la imagen genérica', () => {
    render(<PanoramaViewer panoramas={[{ derivados: [] }]} locale="es" />);
    const img = screen.getByTestId('miniatura-360');
    expect(img).toHaveAttribute('src', '/images/hero-default-480.webp');
    expect(img).toHaveAttribute('data-generica', 'true');
  });

  it('si la miniatura no carga, cambia a la imagen genérica', () => {
    render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
    const [primera] = screen.getAllByTestId('miniatura-360');
    fireEvent.error(primera!);
    expect(screen.getAllByTestId('miniatura-360')[0]).toHaveAttribute(
      'src',
      '/images/hero-default-480.webp',
    );
    expect(screen.getAllByTestId('miniatura-360')[1]).toHaveAttribute(
      'src',
      expect.stringMatching(/panorama1-1024\.webp$/),
    );
  });

  it('AC7.3.7 | avisa que es una carga más pesada y el botón siempre se ve', () => {
    render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
    expect(screen.getAllByText('Carga más pesada: mejor con wifi')).toHaveLength(2);
    expect(
      screen.getAllByRole('button', { name: /Ver en 360° 1\. Carga más pesada/ }),
    ).toHaveLength(1);
  });

  it('renderiza botón "Ver en 360°" en cada card', () => {
    render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
    const buttons = screen.getAllByRole('button', { name: /Ver en 360° \d+/ });
    expect(buttons).toHaveLength(2);
  });

  it('no renderiza nada si array vacío', () => {
    render(<PanoramaViewer panoramas={[]} locale="es" />);
    expect(screen.queryByText('Tour virtual 360°')).not.toBeInTheDocument();
  });

  describe('visor', () => {
    const destroy = vi.fn();
    const manejadores: Record<string, (m?: string) => void> = {};
    const viewer = vi.fn();
    const abrir = (n = 1) =>
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`Ver en 360° ${n}\\.`) }));
    const visor = () => screen.getByTestId('visor-360');

    beforeEach(() => {
      vi.useRealTimers();
      destroy.mockClear();
      viewer.mockReset();
      viewer.mockImplementation(() => {
        const instancia = {
          on: (evento: string, fn: (m?: string) => void) => {
            manejadores[evento] = fn;
            return instancia;
          },
          destroy,
        };
        return instancia;
      });
      (window as unknown as { pannellum: unknown }).pannellum = { viewer };
    });

    it('crea el visor con la panorámica de 4096 px en escritorio', async () => {
      render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
      abrir();
      await waitFor(() => expect(viewer).toHaveBeenCalledTimes(1));
      const [contenedor, opciones] = viewer.mock.calls[0]!;
      expect(contenedor).toBe(visor());
      expect(opciones).toMatchObject({ type: 'equirectangular', autoLoad: true });
      expect(String(opciones.panorama)).toMatch(/derivados\/panorama\/.*panorama1-4096\.webp$/);
    });

    it('en pantallas angostas usa un derivado de 2048 px o menos', async () => {
      const ancho = window.innerWidth;
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
      try {
        render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
        abrir();
        await waitFor(() => expect(viewer).toHaveBeenCalled());
        expect(String(viewer.mock.calls[0]![1].panorama)).toMatch(/panorama1-1024\.webp$/);
      } finally {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: ancho });
      }
    });

    it('muestra «cargando» hasta que la imagen carga', async () => {
      render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
      abrir();
      expect(screen.getByRole('status')).toHaveTextContent('Cargando vista 360°');
      await waitFor(() => expect(viewer).toHaveBeenCalled());
      act(() => manejadores.load?.());
      expect(visor()).toHaveAttribute('data-estado', 'listo');
      expect(screen.queryByRole('status')).toBeNull();
    });

    it('si la imagen falla, avisa en el idioma de la página', async () => {
      render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
      abrir();
      await waitFor(() => expect(viewer).toHaveBeenCalled());
      act(() => manejadores.error?.('no carga'));
      expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar la vista 360°');
    });

    it('Escape cierra, destruye el visor y devuelve el foco al botón', async () => {
      render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
      const boton = screen.getByRole('button', { name: /Ver en 360° 1\./ });
      boton.focus();
      abrir();
      await waitFor(() => expect(viewer).toHaveBeenCalled());
      expect(screen.getByRole('button', { name: 'Cerrar tour 360°' })).toHaveFocus();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(destroy).toHaveBeenCalledTimes(1);
      expect(boton).toHaveFocus();
    });

    it('al reabrir la misma panorámica se crea un visor nuevo', async () => {
      render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
      abrir();
      await waitFor(() => expect(viewer).toHaveBeenCalledTimes(1));
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar tour 360°' }));
      abrir();
      await waitFor(() => expect(viewer).toHaveBeenCalledTimes(2));
      expect(viewer.mock.calls[1]![0]).toBe(visor());
    });

    it('clic fuera del visor cierra el modal', async () => {
      render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
      abrir();
      await waitFor(() => expect(viewer).toHaveBeenCalled());
      fireEvent.click(screen.getByRole('dialog'));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('sin Pannellum disponible muestra el error en vez de quedarse cargando', async () => {
      delete (window as unknown as { pannellum?: unknown }).pannellum;
      render(<PanoramaViewer panoramas={mockPanoramas} locale="es" />);
      abrir();
      expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar la vista 360°');
    });
  });

  it('no renderiza nada si array vacío', () => {
    render(<PanoramaViewer panoramas={[]} locale="es" />);
    expect(screen.queryByText('Tour virtual 360°')).not.toBeInTheDocument();
  });

  it('no renderiza nada si array undefined', () => {
    render(<PanoramaViewer panoramas={undefined} locale="es" />);
    expect(screen.queryByText('Tour virtual 360°')).not.toBeInTheDocument();
  });

  it('usa inglés cuando locale es en', () => {
    setLocale('en');
    render(<PanoramaViewer panoramas={mockPanoramas} locale="en" />);
    expect(screen.getByText('360° Virtual Tour')).toBeInTheDocument();
  });
});
