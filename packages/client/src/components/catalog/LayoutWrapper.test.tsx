import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import es from '../../../messages/es.json';
import LayoutWrapper from '@/components/catalog/LayoutWrapper';

const { pathname } = vi.hoisted(() => ({ pathname: { value: '/es' } }));

vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));
vi.mock('@/components/catalog/NavbarClient', () => ({
  default: () => <nav data-testid="navbar-publica" />,
}));

afterEach(cleanup);

function renderEn(ruta: string) {
  pathname.value = ruta;
  render(
    <NextIntlClientProvider locale="es" messages={es}>
      <LayoutWrapper locale="es" pie={<footer data-testid="pie-publico" />}>
        <main>contenido</main>
      </LayoutWrapper>
    </NextIntlClientProvider>,
  );
}

describe('LayoutWrapper: el panel no lleva la navbar ni el pie públicos', () => {
  it.each(['/es', '/es/venta', '/en/sale', '/es/administracion-de-inmuebles'])(
    '%s lleva navbar y pie',
    (ruta) => {
      renderEn(ruta);
      expect(screen.getByTestId('navbar-publica')).toBeInTheDocument();
      expect(screen.getByTestId('pie-publico')).toBeInTheDocument();
    },
  );

  it.each(['/es/admin', '/es/admin/login', '/en/admin/propiedades'])(
    '%s no lleva navbar ni pie',
    (ruta) => {
      renderEn(ruta);
      expect(screen.queryByTestId('navbar-publica')).toBeNull();
      expect(screen.queryByTestId('pie-publico')).toBeNull();
      expect(screen.getByText('contenido')).toBeInTheDocument();
    },
  );
});
