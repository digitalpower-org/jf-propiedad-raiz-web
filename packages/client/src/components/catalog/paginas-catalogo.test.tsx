import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import VentaPage from '@/app/[locale]/venta/page';
import AlquilerPage from '@/app/[locale]/alquiler/page';
import ProyectosPage from '@/app/[locale]/proyectos/page';

vi.mock('@/components/catalog/CatalogoServidor', () => ({ CatalogoServidor: () => null }));
vi.mock('@/server/metadatos-pagina-fija', () => ({ metadatosPaginaFija: async () => ({}) }));
afterEach(cleanup);

describe.each([
  ['sale', VentaPage],
  ['rent', AlquilerPage],
  ['projects', ProyectosPage],
])('página de catálogo (%s)', (clave, Pagina) => {
  it('no afirma que está vacía antes de saberlo', async () => {
    render(
      await Pagina({
        params: Promise.resolve({ locale: 'es' }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${clave}.title`);
    expect(screen.queryByText(`${clave}.empty`)).toBeNull();
  });
});
