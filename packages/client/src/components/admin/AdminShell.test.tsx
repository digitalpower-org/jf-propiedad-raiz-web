import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { AdminShell } from '@/components/admin/AdminShell';
import { AdminHome } from '@/components/admin/AdminHome';
import { simularConexion } from '@/test/conexion';

const { pathname } = vi.hoisted(() => ({ pathname: { value: '/es/admin' } }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useParams: () => ({ locale: 'es' }),
  usePathname: () => pathname.value,
}));
vi.mock('@/lib/logout', () => ({ cerrarSesion: vi.fn() }));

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
});
afterEach(cleanup);

function renderShell(children: React.ReactNode = <p>contenido</p>) {
  return render(
    <MantineProvider>
      <AdminShell locale="es" email="admin@jfpropiedadraiz.com">
        {children}
      </AdminShell>
    </MantineProvider>,
  );
}

describe('AdminShell', () => {
  it('muestra el correo del usuario y «Cerrar sesión»', () => {
    renderShell();
    // Cabecera (escritorio) y cajón de navegación (móvil).
    expect(screen.getAllByText('admin@jfpropiedadraiz.com').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
  });

  it('navega a Inicio y marca la sección actual', () => {
    pathname.value = '/es/admin';
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Secciones del panel' });
    const inicio = within(nav).getByRole('link', { name: /Inicio/ });
    expect(inicio).toHaveAttribute('href', '/es/admin');
    expect(inicio).toHaveAttribute('aria-current', 'page');
  });

  it('Inmuebles enlaza a /admin/propiedades y se marca dentro de esa sección', () => {
    pathname.value = '/es/admin/propiedades';
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Secciones del panel' });
    const inmuebles = within(nav).getByRole('link', { name: /Inmuebles/ });
    expect(inmuebles).toHaveAttribute('href', '/es/admin/propiedades');
    expect(inmuebles).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: /Inicio/ })).not.toHaveAttribute('aria-current');
  });

  it('Nosotros enlaza a /admin/nosotros (US4.5)', () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Secciones del panel' });
    expect(within(nav).getByRole('link', { name: /Nosotros/ })).toHaveAttribute(
      'href',
      '/es/admin/nosotros',
    );
  });

  it('todas las secciones existen: Servicios ya enlaza y nada dice «Próximamente» (US4.4)', () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Secciones del panel' });
    expect(within(nav).getByRole('link', { name: /Servicios/ })).toHaveAttribute(
      'href',
      '/es/admin/servicios',
    );
    expect(within(nav).queryByText('Próximamente')).toBeNull();
  });

  it('«Ver el sitio» lleva a la portada sin cerrar la sesión (AC1.5.9)', () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Secciones del panel' });
    expect(within(nav).getByRole('link', { name: 'Ver el sitio' })).toHaveAttribute('href', '/es');
  });

  it('tiene un botón de menú para móvil que abre y cierra la navegación', () => {
    renderShell();
    // jsdom no tiene viewport: la clase hidden-from-sm lo deja «oculto» para getByRole.
    const burger = screen.getByLabelText('Abrir menú del panel');
    expect(burger.tagName).toBe('BUTTON');
    expect(burger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(burger);
    expect(burger).toHaveAttribute('aria-expanded', 'true');
  });

  it('pinta el contenido de la página', () => {
    renderShell(<p>contenido de prueba</p>);
    expect(screen.getByText('contenido de prueba')).toBeInTheDocument();
  });
});

describe('AdminHome', () => {
  it('titula «Panel de Administración» sin datos técnicos de la sesión', () => {
    const { container } = render(
      <MantineProvider>
        <AdminHome locale="es" />
      </MantineProvider>,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Panel de Administración' }),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/UID|Ruta protegida|__session/);
  });

  it('muestra una tarjeta por sección y todas enlazan (US4.4)', () => {
    render(
      <MantineProvider>
        <AdminHome locale="es" />
      </MantineProvider>,
    );
    for (const seccion of ['Inmuebles', 'Servicios', 'Nosotros']) {
      expect(screen.getByRole('heading', { level: 2, name: seccion })).toBeInTheDocument();
    }
    expect(screen.queryByText('Próximamente')).toBeNull();
    const enlaces = screen.getAllByRole('link');
    expect(enlaces.map((a) => a.getAttribute('href'))).toEqual([
      '/es/admin/propiedades',
      '/es/admin/servicios',
      '/es/admin/nosotros',
      '/es/admin/aliados',
      '/es/admin/legales',
    ]);
  });
});

describe('AdminShell | sin conexión (AC7.5.6)', () => {
  afterEach(() => simularConexion(true));

  it('muestra un aviso persistente mientras no hay conexión y lo quita al volver', () => {
    renderShell();
    expect(screen.queryByText('Sin conexión')).toBeNull();

    simularConexion(false);
    expect(screen.getByRole('status')).toHaveTextContent('Sin conexión');
    expect(screen.getByText('contenido')).toBeInTheDocument();

    simularConexion(true);
    expect(screen.queryByText('Sin conexión')).toBeNull();
  });
});
