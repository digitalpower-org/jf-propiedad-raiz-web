import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PropertyGallery } from './PropertyGallery';
import type { Foto, DerivadoImagen, VideoYouTube, Panorama } from '@jf/shared-types';

const createMockDerivados = (base: string): DerivadoImagen[] => [
  { clave: `${base}-320.webp`, ancho: 320, alto: 240 },
  { clave: `${base}-640.webp`, ancho: 640, alto: 480 },
  { clave: `${base}-1280.webp`, ancho: 1280, alto: 960 },
  { clave: `${base}-2048.webp`, ancho: 2048, alto: 1536 },
];

const createMockFoto = (base: string): Foto => ({
  derivados: createMockDerivados(base),
});

const mockFotos: Foto[] = [
  createMockFoto('propiedades/JF-0001/foto1'),
  createMockFoto('propiedades/JF-0001/foto2'),
  createMockFoto('propiedades/JF-0001/foto3'),
];

const mockProperty = {
  fotos: mockFotos,
  videos: ['https://www.youtube.com/watch?v=test123'] as VideoYouTube[],
  panoramas: [
    { derivados: [{ clave: 'propiedades/JF-0001/panorama1-4096.webp', ancho: 4096 }] },
  ] as Panorama[],
  titulo: { es: 'Casa Moderna en Laureles', en: 'Modern House in Laureles' },
};

describe('PropertyGallery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renderiza galería principal con primera foto', () => {
    render(
      <PropertyGallery fotos={mockFotos} videos={[]} panoramas={[]} titulo="Test" locale="es" />,
    );
    const images = screen.getAllByAltText(/Test - Galería/);
    expect(images.length).toBeGreaterThanOrEqual(3);
    expect(images[0]).toBeInTheDocument();
  });

  it('renderiza thumbnails cuando hay más de una foto', () => {
    render(
      <PropertyGallery fotos={mockFotos} videos={[]} panoramas={[]} titulo="Test" locale="es" />,
    );
    const thumbnails = screen.getAllByRole('tab');
    expect(thumbnails).toHaveLength(3);
  });

  it('la foto principal es el botón de pantalla completa, sin ícono encima', () => {
    render(
      <PropertyGallery fotos={mockFotos} videos={[]} panoramas={[]} titulo="Test" locale="es" />,
    );
    const boton = screen.getByRole('button', { name: /pantalla completa/i });
    expect(boton).toContainElement(screen.getByTestId('galeria-principal'));
    expect(boton.querySelector('svg')).toBeNull();
  });

  it('con una sola foto también se abre en pantalla completa', () => {
    render(
      <PropertyGallery
        fotos={mockFotos.slice(0, 1)}
        videos={[]}
        panoramas={[]}
        titulo="Test"
        locale="es"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /pantalla completa/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('muestra indicadores de video cuando hay videos', () => {
    render(
      <PropertyGallery
        fotos={mockFotos}
        videos={['https://youtube.com/watch?v=test']}
        panoramas={[]}
        titulo="Test"
        locale="es"
      />,
    );
    const buttons = screen.getAllByRole('button', { name: /Video 1/i });
    expect(buttons.length).toBeGreaterThan(0);
  });

  it('muestra indicadores de panorama cuando hay panoramas', () => {
    render(
      <PropertyGallery
        fotos={mockFotos}
        videos={[]}
        panoramas={mockProperty.panoramas}
        titulo="Test"
        locale="es"
      />,
    );
    const allButtons = screen.getAllByRole('button');
    const panoramaButtons = allButtons.filter((btn) =>
      btn.getAttribute('aria-label')?.includes('Tour virtual 360°'),
    );
    expect(panoramaButtons.length).toBeGreaterThan(0);
  });

  it('no renderiza nada cuando no hay fotos', () => {
    render(<PropertyGallery fotos={[]} videos={[]} panoramas={[]} titulo="Test" locale="es" />);
    expect(screen.getByText(/sin imágenes|no images/i)).toBeInTheDocument();
  });

  it('navega con teclado en fullscreen (ArrowLeft/ArrowRight/Escape)', () => {
    render(
      <PropertyGallery fotos={mockFotos} videos={[]} panoramas={[]} titulo="Test" locale="es" />,
    );
    const fullscreenBtn = screen.getByLabelText(/pantalla completa|fullscreen/i);
    fireEvent.click(fullscreenBtn);
    // En `body`: el marco de la vista previa del editor no la encierra (AC4.1.9).
    expect(screen.getByRole('dialog').parentElement).toBe(document.body);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('PropertyGallery | URL pública de las fotos', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('las imágenes salen del dominio de medios, en derivados/foto/', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://media.test');
    render(<PropertyGallery fotos={mockFotos} titulo="Casa" locale="es" />);
    const fuentes = screen.getAllByRole('img').map((img) => img.getAttribute('src') ?? '');
    expect(fuentes.length).toBeGreaterThan(0);
    for (const src of fuentes) {
      expect(src).toMatch(/^https:\/\/media\.test\/derivados\/foto\/propiedades\/JF-0001\/foto\d-/);
    }
  });
});

// Cada foto trae 4 derivados (320/640/1280/2048) del MISMO encuadre: son tamaños, no fotos distintas.
describe('PropertyGallery | derivados y navegación por foto', () => {
  const fotoPrincipal = () => screen.getByTestId('galeria-principal');

  it('la foto principal no usa el derivado de 320 px: src 1280 + srcset completo (AC7.3.1, AC7.3.3)', () => {
    render(<PropertyGallery fotos={mockFotos} titulo="Casa" locale="es" />);
    const img = fotoPrincipal();
    expect(img.getAttribute('src')).toMatch(/foto1-1280\.webp$/);
    const srcset = img.getAttribute('srcset') ?? '';
    for (const ancho of [320, 640, 1280, 2048]) {
      expect(srcset).toContain(`foto1-${ancho}.webp ${ancho}w`);
    }
    expect(img.getAttribute('sizes')).toBeTruthy();
    expect(img).toHaveAttribute('width', '1280');
    expect(img).toHaveAttribute('height', '960');
    expect(img).toHaveAttribute('decoding', 'async');
  });

  it('el contador de pantalla completa cuenta fotos, no derivados', () => {
    render(<PropertyGallery fotos={mockFotos} titulo="Casa" locale="es" />);
    fireEvent.click(screen.getByLabelText(/pantalla completa|fullscreen/i));
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('en pantalla completa la flecha derecha pasa a la foto siguiente, no a otro tamaño', () => {
    render(<PropertyGallery fotos={mockFotos} titulo="Casa" locale="es" />);
    fireEvent.click(screen.getByLabelText(/pantalla completa|fullscreen/i));
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    const visor = screen.getByRole('dialog').querySelector('img');
    expect(visor?.getAttribute('src')).toMatch(/foto2-2048\.webp$/);
  });

  it('al elegir una miniatura cambia la foto principal y la marca seleccionada', () => {
    render(<PropertyGallery fotos={mockFotos} titulo="Casa" locale="es" />);
    const miniaturas = screen.getAllByRole('tab');
    fireEvent.click(miniaturas[2]!);
    expect(fotoPrincipal().getAttribute('src')).toMatch(/foto3-1280\.webp$/);
    expect(miniaturas[2]).toHaveAttribute('aria-selected', 'true');
    expect(miniaturas[0]).toHaveAttribute('aria-selected', 'false');
  });

  it('la pantalla completa abre en la foto elegida, no en la primera', () => {
    render(<PropertyGallery fotos={mockFotos} titulo="Casa" locale="es" />);
    fireEvent.click(screen.getAllByRole('tab')[2]!);
    fireEvent.click(screen.getByLabelText(/pantalla completa|fullscreen/i));
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(fotoPrincipal().getAttribute('src')).toMatch(/foto3-1280\.webp$/);
  });

  it('las miniaturas declaran srcset, sizes de 80px y carga diferida (AC7.3.10)', () => {
    render(<PropertyGallery fotos={mockFotos} titulo="Casa" locale="es" />);
    const mini = screen.getAllByRole('tab')[1]!.querySelector('img')!;
    expect(mini.getAttribute('src')).toMatch(/foto2-320\.webp$/);
    expect(mini.getAttribute('srcset')).toContain('foto2-640.webp 640w');
    expect(mini).toHaveAttribute('sizes', '80px');
    expect(mini).toHaveAttribute('loading', 'lazy');
    expect(mini).toHaveAttribute('decoding', 'async');
    expect(mini).toHaveAttribute('width', '80');
    expect(mini).toHaveAttribute('height', '60');
  });
});
