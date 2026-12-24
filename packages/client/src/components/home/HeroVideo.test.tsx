import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { RED_EN_CALMA_MS } from '@/lib/primera-carga';
import { ESPERA_MAXIMA_MS, HeroVideo } from './HeroVideo';

const VIDEO = '/videos/hero.mp4';
const VIDEO_MOVIL = '/videos/hero-movil.mp4';

function simularPantalla(ancho: number, movimientoReducido = false) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((consulta: string) => ({
      matches: consulta.includes('min-width: 641px')
        ? ancho >= 641
        : movimientoReducido && consulta.includes('reduce'),
      media: consulta,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function simularConexion(connection: object | undefined) {
  vi.stubGlobal('navigator', { ...navigator, connection });
}

function simularDuracionDeCarga(ms: number) {
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
    { responseStart: 300, loadEventStart: 300 + ms } as PerformanceNavigationTiming,
  ]);
}

function pintar(srcMovil: string | null = VIDEO_MOVIL) {
  const { container } = render(<HeroVideo src={VIDEO} srcMovil={srcMovil} />);
  return {
    video: () => container.querySelector('video'),
    fuente: () => container.querySelector('source')?.getAttribute('src'),
  };
}

const avanzar = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('HeroVideo', () => {
  it('en el computador pinta el video silenciado, en bucle e inline', () => {
    simularPantalla(1280);
    const { video, fuente } = pintar();
    avanzar(RED_EN_CALMA_MS);
    expect(video()?.muted).toBe(true);
    expect(video()?.loop).toBe(true);
    expect(video()?.hasAttribute('playsinline')).toBe(true);
    expect(video()?.getAttribute('aria-hidden')).toBe('true');
    expect(fuente()).toBe(VIDEO);
    // Invisible hasta que empieza a reproducirse (fundido desde la imagen del hero).
    expect(video()?.dataset.visible).toBe('false');
    fireEvent.playing(video()!);
    expect(video()?.dataset.visible).toBe('true');
  });

  it('no pide el video hasta que la página cargó y la red quedó en calma', () => {
    simularPantalla(412);
    simularConexion({ effectiveType: '4g', downlink: 10 });
    const estado = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
    const { video } = pintar();
    avanzar(60_000);
    expect(video()).toBeNull();

    estado.mockReturnValue('complete');
    fireEvent.load(window);
    avanzar(RED_EN_CALMA_MS - 1);
    expect(video()).toBeNull();
    avanzar(1);
    expect(video()).not.toBeNull();
  });

  it.each([
    ['Wi-Fi', { type: 'wifi', effectiveType: '4g', downlink: 10 }],
    ['datos móviles con buena señal', { type: 'cellular', effectiveType: '4g', downlink: 5 }],
  ])('en el celular con %s carga la versión móvil', (_, conexion) => {
    simularPantalla(412);
    simularConexion(conexion);
    const { fuente } = pintar();
    avanzar(RED_EN_CALMA_MS);
    expect(fuente()).toBe(VIDEO_MOVIL);
  });

  it.each([
    ['señal 3G', { effectiveType: '3g', downlink: 2 }],
    ['señal 2G', { effectiveType: '2g' }],
    ['4G muy lento', { effectiveType: '4g', downlink: 0.8 }],
    ['ahorro de datos', { effectiveType: '4g', downlink: 10, saveData: true }],
  ])('en el celular con %s queda la imagen', (_, conexion) => {
    simularPantalla(412);
    simularConexion(conexion);
    const { video } = pintar();
    avanzar(RED_EN_CALMA_MS);
    expect(video()).toBeNull();
  });

  it('en el iPhone (sin datos de conexión) carga el video si la página bajó rápido', () => {
    simularPantalla(412);
    simularConexion(undefined);
    simularDuracionDeCarga(1200);
    const { fuente } = pintar();
    avanzar(RED_EN_CALMA_MS);
    expect(fuente()).toBe(VIDEO_MOVIL);
  });

  it('en el iPhone queda la imagen si la página tardó en bajar', () => {
    simularPantalla(412);
    simularConexion(undefined);
    simularDuracionDeCarga(9000);
    const { video } = pintar();
    avanzar(RED_EN_CALMA_MS);
    expect(video()).toBeNull();
  });

  it('en el celular cancela el video si no arranca a tiempo', () => {
    simularPantalla(412);
    simularConexion({ effectiveType: '4g', downlink: 10 });
    const { video } = pintar();
    avanzar(RED_EN_CALMA_MS);
    const elemento = video()!;
    avanzar(ESPERA_MAXIMA_MS);
    expect(video()).toBeNull();
    // Sin fuente y con `load()`, el navegador corta la descarga.
    expect(elemento.querySelector('source')).toBeNull();
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalled();
  });

  it('en el celular vuelve a la imagen si el video se queda detenido', () => {
    simularPantalla(412);
    simularConexion({ effectiveType: '4g', downlink: 10 });
    const { video } = pintar();
    avanzar(RED_EN_CALMA_MS);
    fireEvent.playing(video()!);
    avanzar(ESPERA_MAXIMA_MS * 2);
    expect(video()).not.toBeNull();
    fireEvent.waiting(video()!);
    avanzar(ESPERA_MAXIMA_MS);
    expect(video()).toBeNull();
  });

  it('con «reducir movimiento» no carga el video', () => {
    simularPantalla(1280, true);
    const { video } = pintar();
    avanzar(RED_EN_CALMA_MS);
    expect(video()).toBeNull();
  });

  it('en el celular sin versión móvil no carga video', () => {
    simularPantalla(412);
    simularConexion({ effectiveType: '4g', downlink: 10 });
    const { video } = pintar(null);
    avanzar(RED_EN_CALMA_MS);
    expect(video()).toBeNull();
  });
});
