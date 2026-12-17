import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { HeroVideo } from './HeroVideo';

function simularMovimientoReducido(reducido: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((consulta: string) => ({
      matches: reducido && consulta.includes('reduce'),
      media: consulta,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HeroVideo', () => {
  it('con la página cargada pinta el video silenciado, en bucle e inline', () => {
    simularMovimientoReducido(false);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container } = render(<HeroVideo src="/videos/hero.mp4" />);
    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    expect(video?.muted).toBe(true);
    expect(video?.loop).toBe(true);
    expect(video?.hasAttribute('playsinline')).toBe(true);
    expect(video?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('source')?.getAttribute('src')).toBe('/videos/hero.mp4');
    // Invisible hasta que empieza a reproducirse (fundido desde la imagen del hero).
    expect(video?.dataset.visible).toBe('false');
  });

  it('con «reducir movimiento» no carga el video', () => {
    simularMovimientoReducido(true);
    const { container } = render(<HeroVideo src="/videos/hero.mp4" />);
    expect(container.querySelector('video')).toBeNull();
  });
});
