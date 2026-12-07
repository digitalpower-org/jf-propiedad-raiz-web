import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { EditarInmueble } from '@/components/admin/EditarInmueble';
import { ApiError } from '@/lib/api-error';

const { obtenerInmuebleAdmin } = vi.hoisted(() => ({ obtenerInmuebleAdmin: vi.fn() }));
vi.mock('@/lib/admin-propiedades', () => ({ obtenerInmuebleAdmin }));
vi.mock('@/components/admin/InmuebleForm', () => ({
  InmuebleForm: ({ inmueble }: { inmueble: { codigo: string } }) => (
    <p data-testid="formulario">{inmueble.codigo}</p>
  ),
}));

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
});
beforeEach(() => {
  obtenerInmuebleAdmin.mockReset();
});
afterEach(cleanup);

const renderEditar = () =>
  render(
    <MantineProvider>
      <EditarInmueble locale="es" id="p1" />
    </MantineProvider>,
  );

describe('EditarInmueble', () => {
  it('mientras carga lo indica', () => {
    obtenerInmuebleAdmin.mockReturnValue(new Promise(() => undefined));
    renderEditar();
    expect(screen.getByText('Cargando inmueble…')).toBeInTheDocument();
  });

  it('con el inmueble cargado muestra el formulario', async () => {
    obtenerInmuebleAdmin.mockResolvedValue({ id: 'p1', codigo: 'JF-0001' });
    renderEditar();
    expect(await screen.findByTestId('formulario')).toHaveTextContent('JF-0001');
    expect(obtenerInmuebleAdmin).toHaveBeenCalledWith('p1');
  });

  it('si no existe lo dice y enlaza al listado', async () => {
    obtenerInmuebleAdmin.mockRejectedValue(
      new ApiError({ code: 'PROPERTY_NOT_FOUND', message: 'x', status: 404 }),
    );
    renderEditar();
    expect(await screen.findByText('Este inmueble no existe o fue eliminado.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Volver a inmuebles/ })).toHaveAttribute(
      'href',
      '/es/admin/propiedades',
    );
  });

  it('si falla la carga permite reintentar', async () => {
    obtenerInmuebleAdmin
      .mockRejectedValueOnce(new Error('red'))
      .mockResolvedValueOnce({ id: 'p1', codigo: 'JF-0001' });
    renderEditar();
    expect(await screen.findByRole('alert')).toHaveTextContent(/No se pudo cargar/);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByTestId('formulario')).toBeInTheDocument();
  });
});
