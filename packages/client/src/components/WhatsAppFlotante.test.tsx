import { render, screen, cleanup, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import WhatsAppFlotante from '@/components/WhatsAppFlotante';
import { MENSAJE_WHATSAPP_GENERAL } from '@/lib/whatsapp-mensajes';

const mockUsePathname = vi.fn();
const mockLocale = vi.fn(() => 'es');
vi.mock('next/navigation', () => ({ usePathname: () => mockUsePathname() }));

vi.mock('next-intl', () => ({
  useLocale: () => mockLocale(),
  useTranslations: () => (clave: string) =>
    ({
      whatsapp: 'WhatsApp',
      whatsappText: 'Escríbanos por WhatsApp',
    })[clave] ?? clave,
}));

const mockNumero = vi.fn<() => string | null>();
vi.mock('@/lib/whatsapp', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/whatsapp')>()),
  getWhatsAppNumber: () => mockNumero(),
}));

let alCruzar: ((entradas: { isIntersecting: boolean }[]) => void) | null = null;
class ObservadorFalso {
  constructor(cb: (entradas: { isIntersecting: boolean }[]) => void) {
    alCruzar = cb;
  }
  observe() {}
  disconnect() {}
}

describe('WhatsAppFlotante', () => {
  beforeEach(() => {
    mockNumero.mockReturnValue('573001234567');
    vi.stubGlobal('IntersectionObserver', ObservadorFalso);
    mockUsePathname.mockReturnValue('/es/venta');
    mockLocale.mockReturnValue('es');
    alCruzar = null;
  });

  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('enlaza a wa.me con el mensaje y nombre accesible', () => {
    render(<WhatsAppFlotante />);
    const enlace = screen.getByRole('link', { name: 'Escríbanos por WhatsApp' });
    expect(enlace.getAttribute('href')).toBe(
      `https://wa.me/573001234567?text=${encodeURIComponent(MENSAJE_WHATSAPP_GENERAL)}`,
    );
    expect(enlace.getAttribute('target')).toBe('_blank');
  });

  it.each(['/es/propiedad/casa-JF-0001', '/en/property/casa-JF-0001', '/es/consigne-su-propiedad'])(
    'no aparece en %s (la página ya tiene su acción fija)',
    (ruta) => {
      mockUsePathname.mockReturnValue(ruta);
      render(<WhatsAppFlotante />);
      expect(screen.queryByTestId('whatsapp-flotante')).toBeNull();
    },
  );

  it('no aparece sin número configurado', () => {
    mockNumero.mockReturnValue(null);
    render(<WhatsAppFlotante />);
    expect(screen.queryByTestId('whatsapp-flotante')).toBeNull();
  });

  it('se aparta y sale del orden de tabulación cuando el pie está a la vista', () => {
    const pie = document.createElement('footer');
    pie.setAttribute('data-pie-sitio', '');
    document.body.appendChild(pie);

    render(<WhatsAppFlotante />);
    const enlace = screen.getByTestId('whatsapp-flotante');
    expect(enlace.hasAttribute('data-oculto')).toBe(false);

    act(() => alCruzar?.([{ isIntersecting: true }]));
    expect(enlace.hasAttribute('data-oculto')).toBe(true);
    expect(enlace.getAttribute('tabindex')).toBe('-1');
    expect(enlace.getAttribute('aria-hidden')).toBe('true');

    act(() => alCruzar?.([{ isIntersecting: false }]));
    expect(enlace.hasAttribute('data-oculto')).toBe(false);
  });

  it('en inglés el mensaje sigue en español y avisa que el visitante quizá no habla español', () => {
    mockLocale.mockReturnValue('en');
    mockUsePathname.mockReturnValue('/en/sale');
    render(<WhatsAppFlotante />);
    const texto = decodeURIComponent(
      screen.getByRole('link').getAttribute('href')?.split('?text=')[1] ?? '',
    );
    expect(texto).toMatch(/^Hola, me interesa un inmueble\./);
    expect(texto).toContain('versión en inglés del sitio');
  });
});
