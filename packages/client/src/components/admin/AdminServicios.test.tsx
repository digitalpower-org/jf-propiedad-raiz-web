import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { AdminServicios } from '@/components/admin/AdminServicios';
import type { ServicioAdmin } from '@/lib/admin-servicios';

const { listarServiciosAdmin, ocultarServicio, activarServicio, reordenarServicios } = vi.hoisted(
  () => ({
    listarServiciosAdmin: vi.fn(),
    ocultarServicio: vi.fn(),
    activarServicio: vi.fn(),
    reordenarServicios: vi.fn(),
  }),
);
vi.mock('@/lib/admin-servicios', async (original) => ({
  ...(await original<typeof import('@/lib/admin-servicios')>()),
  listarServiciosAdmin,
  ocultarServicio,
  activarServicio,
  reordenarServicios,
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

const servicio = (id: string, status: ServicioAdmin['status'], orden: number): ServicioAdmin => ({
  id,
  slug: id,
  titulo: { es: `Servicio ${id}` },
  orden,
  status,
});
const A = servicio('a', 'ACTIVE', 0);
const B = servicio('b', 'HIDDEN', 1);

beforeEach(() => {
  listarServiciosAdmin.mockReset();
  ocultarServicio.mockReset();
  activarServicio.mockReset();
  reordenarServicios.mockReset();
});
afterEach(cleanup);

const renderLista = () =>
  render(
    <MantineProvider>
      <AdminServicios locale="es" />
    </MantineProvider>,
  );
const fila = (nombre: string) => screen.getByText(nombre).closest('tr')!;
const titulos = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getByText(/^Servicio /).textContent);

describe('AdminServicios | listado (US4.4)', () => {
  it('el estado es texto, no botón, y «Activar» resalta más que «Editar» y «Ocultar»', async () => {
    listarServiciosAdmin.mockResolvedValue([A, B]);
    renderLista();
    await screen.findByText('Servicio a');
    expect(within(fila('Servicio a')).getByText('Activo').tagName).toBe('SPAN');
    expect(within(fila('Servicio a')).getByText('Activo')).toHaveAttribute('data-activo', 'true');
    expect(within(fila('Servicio b')).getByText('Oculto')).toHaveAttribute('data-activo', 'false');
    expect(within(fila('Servicio b')).getByRole('button', { name: 'Activar' })).toHaveAttribute(
      'data-variant',
      'filled',
    );
    expect(within(fila('Servicio a')).getByRole('button', { name: 'Ocultar' })).toHaveAttribute(
      'data-variant',
      'default',
    );
    expect(within(fila('Servicio a')).getByRole('link', { name: 'Editar' })).toHaveAttribute(
      'data-variant',
      'outline',
    );
  });

  it('muestra cada servicio con su estado, editar y el enlace para crear', async () => {
    listarServiciosAdmin.mockResolvedValue([A, B]);
    renderLista();
    await screen.findByText('Servicio a');
    expect(within(fila('Servicio a')).getByText('Activo')).toBeInTheDocument();
    expect(within(fila('Servicio b')).getByText('Oculto')).toBeInTheDocument();
    expect(within(fila('Servicio a')).getByRole('link', { name: 'Editar' })).toHaveAttribute(
      'href',
      '/es/admin/servicios/a',
    );
    expect(screen.getByRole('link', { name: 'Nuevo servicio' })).toHaveAttribute(
      'href',
      '/es/admin/servicios/nuevo',
    );
  });

  it('sin servicios lo dice y ofrece crear el primero (AC4.4.5)', async () => {
    listarServiciosAdmin.mockResolvedValue([]);
    renderLista();
    expect(await screen.findByText(/Aún no hay servicios/)).toBeInTheDocument();
  });

  it('si falla la carga muestra «Reintentar»', async () => {
    listarServiciosAdmin.mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce([A]);
    renderLista();
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Servicio a')).toBeInTheDocument();
  });
});

describe('AdminServicios | ocultar y activar (AC4.4.4)', () => {
  it('ocultar pide confirmación en un modal y «Cancelar» no cambia nada', async () => {
    listarServiciosAdmin.mockResolvedValue([A]);
    renderLista();
    fireEvent.click(
      within(fila(await screenText('Servicio a'))).getByRole('button', { name: 'Ocultar' }),
    );
    const modal = await screen.findByRole('dialog', { name: '¿Ocultar «Servicio a»?' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Cancelar' }));
    expect(ocultarServicio).not.toHaveBeenCalled();
  });

  it('«Sí, ocultar» lo oculta y recarga la lista', async () => {
    listarServiciosAdmin
      .mockResolvedValueOnce([A])
      .mockResolvedValueOnce([{ ...A, status: 'HIDDEN' }]);
    ocultarServicio.mockResolvedValue(undefined);
    renderLista();
    fireEvent.click(
      within(fila(await screenText('Servicio a'))).getByRole('button', { name: 'Ocultar' }),
    );
    const modal = await screen.findByRole('dialog');
    fireEvent.click(within(modal).getByRole('button', { name: 'Sí, ocultar' }));
    await waitFor(() => expect(ocultarServicio).toHaveBeenCalledWith('a'));
    expect(await within(fila('Servicio a')).findByText('Oculto')).toBeInTheDocument();
  });

  it('activar no pide confirmación; si falla lo explica', async () => {
    listarServiciosAdmin.mockResolvedValue([B]);
    activarServicio.mockRejectedValue(new Error('500'));
    renderLista();
    fireEvent.click(
      within(fila(await screenText('Servicio b'))).getByRole('button', { name: 'Activar' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo activar «Servicio b». Intente de nuevo.',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('si falla ocultar, cierra el modal y lo explica', async () => {
    listarServiciosAdmin.mockResolvedValue([A]);
    ocultarServicio.mockRejectedValue(new Error('500'));
    renderLista();
    fireEvent.click(
      within(fila(await screenText('Servicio a'))).getByRole('button', { name: 'Ocultar' }),
    );
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, ocultar' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo ocultar «Servicio a»');
  });
});

describe('AdminServicios | orden público (AC4.4.3)', () => {
  it('subir y bajar guardan el orden enseguida con los ids en su nuevo orden', async () => {
    listarServiciosAdmin.mockResolvedValue([A, B]);
    reordenarServicios.mockResolvedValue(undefined);
    renderLista();
    await screen.findByText('Servicio a');
    expect(screen.getByRole('button', { name: 'Subir Servicio a' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bajar Servicio b' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Subir Servicio b' }));
    await waitFor(() => expect(reordenarServicios).toHaveBeenCalledWith(['b', 'a']));
  });

  it('si falla, la lista vuelve al orden anterior y lo explica', async () => {
    listarServiciosAdmin.mockResolvedValue([A, B]);
    let fallar: (e: Error) => void = () => {};
    reordenarServicios.mockImplementation(
      () => new Promise((_ok, rechazar) => (fallar = rechazar)),
    );
    renderLista();
    await screen.findByText('Servicio a');
    fireEvent.click(screen.getByRole('button', { name: 'Bajar Servicio a' }));
    // Mientras guarda ya se ve el nuevo orden.
    await waitFor(() => expect(titulos()).toEqual(['Servicio b', 'Servicio a']));
    fallar(new Error('500'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo guardar el nuevo orden. Intente de nuevo.',
    );
    await waitFor(() => expect(titulos()).toEqual(['Servicio a', 'Servicio b']));
  });
});

async function screenText(texto: string) {
  await screen.findByText(texto);
  return texto;
}
