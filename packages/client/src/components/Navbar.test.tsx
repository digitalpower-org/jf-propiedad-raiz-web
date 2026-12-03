import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import Navbar from '@/components/Navbar';

const { pathname } = vi.hoisted(() => ({ pathname: { value: '/es' } }));

vi.mock('next/navigation', () => ({
  usePathname: () => pathname.value,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ locale: 'es' }),
}));
vi.mock('next-intl', () => ({ useTranslations: () => (clave: string) => clave }));
vi.mock('@/components/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }));
vi.mock('@/components/MobileMenu', () => ({ MobileMenu: () => null }));
vi.mock('@/lib/whatsapp', () => ({
  BRAND_NAME: 'JF Propiedad Raíz',
  getWhatsAppNumber: () => null,
  buildWhatsAppUrl: () => '',
}));

afterEach(cleanup);

function enlacesEn(ruta: string) {
  pathname.value = ruta;
  render(<Navbar locale="es" />);
  const nav = screen.getAllByRole('navigation')[0]!;
  return {
    activos: within(nav)
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'page')
      .map((a) => a.textContent?.trim()),
  };
}

describe('Navbar | enlace activo', () => {
  it('en la portada marca solo «Inicio»', () => {
    expect(enlacesEn('/es').activos).toEqual(['Inicio']);
  });

  it('en /es/servicios marca «Servicios» y no «Inicio»', () => {
    expect(enlacesEn('/es/servicios').activos).toEqual(['Servicios']);
  });

  it('en el detalle de un servicio sigue marcando «Servicios»', () => {
    expect(enlacesEn('/es/servicios/asesoria-legal').activos).toEqual(['Servicios']);
  });

  it('en una ficha de inmueble no marca ninguna sección', () => {
    expect(enlacesEn('/es/propiedad/casa-en-rionegro-JF-0019').activos).toEqual([]);
  });
});
