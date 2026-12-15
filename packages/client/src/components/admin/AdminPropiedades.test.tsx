import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { focusManager } from '@tanstack/react-query';
import { AdminPropiedades } from '@/components/admin/AdminPropiedades';
import type { InmuebleAdmin } from '@/lib/admin-propiedades';
import { ApiError } from '@/lib/api-error';
import { reiniciarClienteAdmin } from '@/lib/admin-query-client';

const { listarInmueblesAdmin, ocultarInmueble, activarInmueble, restaurarInmueble } = vi.hoisted(
  () => ({
    listarInmueblesAdmin: vi.fn(),
    ocultarInmueble: vi.fn(),
    activarInmueble: vi.fn(),
    restaurarInmueble: vi.fn(),
  }),
);
vi.mock('@/lib/admin-propiedades', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin-propiedades')>()),
  listarInmueblesAdmin,
  ocultarInmueble,
  activarInmueble,
  restaurarInmueble,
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

const ACTIVO: InmuebleAdmin = {
  id: 'p1',
  codigo: 'JF-0001',
  slug: 'casa-envigado',
  titulo: { es: 'Casa en Envigado' },
  operacion: 'VENTA',
  status: 'ACTIVE',
  destacada: false,
  updatedAt: '2026-12-01T10:00:00.000Z',
};
const OCULTO: InmuebleAdmin = {
  ...ACTIVO,
  id: 'p2',
  codigo: 'JF-0002',
  slug: 'apto-laureles',
  titulo: { es: 'Apartamento en Laureles' },
  operacion: 'ALQUILER',
  status: 'HIDDEN',
};

beforeEach(() => {
  listarInmueblesAdmin.mockReset();
  ocultarInmueble.mockReset();
  activarInmueble.mockReset();
  restaurarInmueble.mockReset();
});
afterEach(cleanup);

function renderLista() {
  return render(
    <MantineProvider>
      <AdminPropiedades locale="es" />
    </MantineProvider>,
  );
}

const fila = (codigo: string) => screen.getByText(codigo).closest('tr') as HTMLElement;

describe('AdminPropiedades (AC4.1.1)', () => {
  it('mientras carga lo indica', () => {
    listarInmueblesAdmin.mockReturnValue(new Promise(() => undefined));
    renderLista();
    expect(screen.getByText('Cargando inmuebles…')).toBeInTheDocument();
  });

  it('muestra código, título, operación y estado de cada inmueble', async () => {
    listarInmueblesAdmin.mockResolvedValue([ACTIVO, OCULTO]);
    renderLista();
    expect(await screen.findByText('JF-0001')).toBeInTheDocument();
    for (const encabezado of ['Código', 'Título', 'Operación', 'Estado']) {
      expect(screen.getByRole('columnheader', { name: encabezado })).toBeInTheDocument();
    }
    const activo = within(fila('JF-0001'));
    expect(activo.getByText('Casa en Envigado')).toBeInTheDocument();
    expect(activo.getByText('Venta')).toBeInTheDocument();
    expect(activo.getByText('Activo')).toBeInTheDocument();
    const oculto = within(fila('JF-0002'));
    expect(oculto.getByText('Alquiler')).toBeInTheDocument();
    expect(oculto.getByText('Oculto')).toBeInTheDocument();
  });

  it('ofrece Ocultar a los activos y Activar a los ocultos', async () => {
    listarInmueblesAdmin.mockResolvedValue([ACTIVO, OCULTO]);
    renderLista();
    await screen.findByText('JF-0001');
    expect(within(fila('JF-0001')).getByRole('button', { name: /Ocultar/ })).toBeInTheDocument();
    expect(within(fila('JF-0001')).queryByRole('button', { name: /Activar/ })).toBeNull();
    expect(within(fila('JF-0002')).getByRole('button', { name: /Activar/ })).toBeInTheDocument();
    expect(within(fila('JF-0002')).queryByRole('button', { name: /Ocultar/ })).toBeNull();
  });

  it('al ocultar llama al BFF y recarga la lista', async () => {
    listarInmueblesAdmin
      .mockResolvedValueOnce([ACTIVO])
      .mockResolvedValueOnce([{ ...ACTIVO, status: 'HIDDEN' }]);
    ocultarInmueble.mockResolvedValue(undefined);
    renderLista();
    await screen.findByText('JF-0001');
    fireEvent.click(within(fila('JF-0001')).getByRole('button', { name: /Ocultar/ }));
    await waitFor(() => expect(within(fila('JF-0001')).getByText('Oculto')).toBeInTheDocument());
    expect(ocultarInmueble).toHaveBeenCalledWith('p1');
    expect(listarInmueblesAdmin).toHaveBeenCalledTimes(2);
  });

  it('al activar llama al BFF y recarga la lista', async () => {
    listarInmueblesAdmin
      .mockResolvedValueOnce([OCULTO])
      .mockResolvedValueOnce([{ ...OCULTO, status: 'ACTIVE' }]);
    activarInmueble.mockResolvedValue(undefined);
    renderLista();
    await screen.findByText('JF-0002');
    fireEvent.click(within(fila('JF-0002')).getByRole('button', { name: /Activar/ }));
    await waitFor(() => expect(within(fila('JF-0002')).getByText('Activo')).toBeInTheDocument());
    expect(activarInmueble).toHaveBeenCalledWith('p2');
  });

  it('si la acción falla, avisa con el código y no pierde la lista', async () => {
    listarInmueblesAdmin.mockResolvedValue([ACTIVO]);
    ocultarInmueble.mockRejectedValue(new Error('x'));
    renderLista();
    await screen.findByText('JF-0001');
    fireEvent.click(within(fila('JF-0001')).getByRole('button', { name: /Ocultar/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/No se pudo ocultar JF-0001/);
    expect(screen.getByText('JF-0001')).toBeInTheDocument();
  });

  it('si no se puede activar por falta de fotos, lo explica sin pedir reintentar (AC4.2.8)', async () => {
    listarInmueblesAdmin.mockResolvedValue([OCULTO]);
    activarInmueble.mockRejectedValue(
      new ApiError({
        code: 'VALIDATION_ERROR',
        message: 'Campos obligatorios para activar',
        details: [{ field: 'fotos', issue: 'Se requiere al menos una foto' }] as never,
        status: 422,
      }),
    );
    renderLista();
    await screen.findByText('JF-0002');
    fireEvent.click(within(fila('JF-0002')).getByRole('button', { name: /Activar/ }));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(
      'No se puede activar JF-0002: le falta al menos una foto. Ábralo con «Editar» para completarlo.',
    );
    expect(alerta).not.toHaveTextContent(/Intente de nuevo|Campos obligatorios/);
  });

  it('si faltan otros datos obligatorios, los nombra en español', async () => {
    listarInmueblesAdmin.mockResolvedValue([OCULTO]);
    activarInmueble.mockRejectedValue(
      new ApiError({
        code: 'VALIDATION_ERROR',
        message: 'x',
        details: [
          { field: 'precio', issue: 'x' },
          { field: 'municipio', issue: 'x' },
        ] as never,
        status: 422,
      }),
    );
    renderLista();
    await screen.findByText('JF-0002');
    fireEvent.click(within(fila('JF-0002')).getByRole('button', { name: /Activar/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se puede activar JF-0002: le falta precio y municipio. Ábralo con «Editar» para completarlo.',
    );
  });

  it('si la carga falla, avisa y permite reintentar', async () => {
    listarInmueblesAdmin.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce([ACTIVO]);
    renderLista();
    expect(await screen.findByRole('alert')).toHaveTextContent(/No se pudieron cargar/);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('JF-0001')).toBeInTheDocument();
  });

  it('sin inmuebles muestra el estado vacío', async () => {
    listarInmueblesAdmin.mockResolvedValue([]);
    renderLista();
    expect(await screen.findByText('Aún no hay inmuebles.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('AdminPropiedades | abrir el editor (AC4.1.1)', () => {
  it('tiene «Nuevo inmueble» y un enlace «Editar» por fila', async () => {
    listarInmueblesAdmin.mockResolvedValue([ACTIVO, OCULTO]);
    renderLista();
    await screen.findByText('JF-0001');
    expect(screen.getByRole('link', { name: /Nuevo inmueble/ })).toHaveAttribute(
      'href',
      '/es/admin/propiedades/nueva',
    );
    expect(within(fila('JF-0001')).getByRole('link', { name: /Editar/ })).toHaveAttribute(
      'href',
      '/es/admin/propiedades/p1',
    );
    expect(within(fila('JF-0002')).getByRole('link', { name: /Editar/ })).toHaveAttribute(
      'href',
      '/es/admin/propiedades/p2',
    );
  });

  it('con la lista vacía también ofrece «Nuevo inmueble»', async () => {
    listarInmueblesAdmin.mockResolvedValue([]);
    renderLista();
    await screen.findByText('Aún no hay inmuebles.');
    expect(screen.getByRole('link', { name: /Nuevo inmueble/ })).toBeInTheDocument();
  });
});

describe('AdminPropiedades | consultas del panel (US7.4, AC7.4.6)', () => {
  it('volver al listado con los datos frescos no repite la petición', async () => {
    listarInmueblesAdmin.mockResolvedValue([ACTIVO]);
    renderLista();
    expect(await screen.findByText('JF-0001')).toBeInTheDocument();
    cleanup();

    renderLista();
    expect(screen.getByText('JF-0001')).toBeInTheDocument();
    expect(listarInmueblesAdmin).toHaveBeenCalledTimes(1);
  });

  it('volver a la pestaña del navegador no recarga la lista', async () => {
    // Datos ya viejos: así solo el ajuste refetchOnWindowFocus evita la recarga.
    reiniciarClienteAdmin({ queries: { retry: false, staleTime: 0 } });
    listarInmueblesAdmin.mockResolvedValue([ACTIVO]);
    renderLista();
    expect(await screen.findByText('JF-0001')).toBeInTheDocument();
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(listarInmueblesAdmin).toHaveBeenCalledTimes(1);
    focusManager.setFocused(undefined);
  });

  it('AC7.4.10 | si el servidor tarda más de 15 s lo explica y ofrece reintentar', async () => {
    listarInmueblesAdmin.mockRejectedValueOnce(
      new ApiError({ code: 'TIMEOUT', message: 'x', status: 0 }),
    );
    listarInmueblesAdmin.mockResolvedValueOnce([ACTIVO]);
    renderLista();
    expect(await screen.findByText(/tardó más de 15 segundos/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nuevo inmueble' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('JF-0001')).toBeInTheDocument();
  });
});

describe('AdminPropiedades | papelera (AC1.7.10, AC1.7.11)', () => {
  const DIA = 86_400_000;
  const ELIMINADO: InmuebleAdmin = {
    ...OCULTO,
    id: 'p9',
    codigo: 'JF-0009',
    titulo: { es: 'Lote en Rionegro' },
    status: 'DELETED',
    expiresAt: new Date(Date.now() + 12 * DIA - 60_000).toISOString(),
  };
  const VENCIDO: InmuebleAdmin = {
    ...ELIMINADO,
    id: 'p8',
    codigo: 'JF-0008',
    expiresAt: new Date(Date.now() - DIA).toISOString(),
  };
  const SIN_FECHA: InmuebleAdmin = { ...ELIMINADO, id: 'p7', codigo: 'JF-0007', expiresAt: null };

  beforeEach(() => {
    reiniciarClienteAdmin({ queries: { retry: false } });
    listarInmueblesAdmin.mockImplementation((estado: string) =>
      Promise.resolve(estado === 'deleted' ? [ELIMINADO, VENCIDO, SIN_FECHA] : [ACTIVO]),
    );
  });

  const abrirPapelera = () => fireEvent.click(screen.getByRole('tab', { name: 'Papelera' }));

  it('la papelera solo se pide al abrir su pestaña', async () => {
    renderLista();
    await screen.findByText('JF-0001');
    expect(listarInmueblesAdmin).not.toHaveBeenCalledWith('deleted');
    abrirPapelera();
    await screen.findByText('JF-0009');
    expect(listarInmueblesAdmin).toHaveBeenCalledWith('deleted');
  });

  it('muestra días restantes como texto; vencido y sin fecha también', async () => {
    renderLista();
    abrirPapelera();
    expect(
      within(await screen.findByText('JF-0009').then(() => fila('JF-0009'))).getByText('12 días'),
    ).toBeInTheDocument();
    expect(within(fila('JF-0008')).getByText('Pendiente de borrado')).toBeInTheDocument();
    expect(within(fila('JF-0007')).getByText('—')).toBeInTheDocument();
  });

  it('en la papelera no hay activar ni ocultar, solo restaurar', async () => {
    renderLista();
    abrirPapelera();
    await screen.findByText('JF-0009');
    const f = fila('JF-0009');
    expect(within(f).queryByRole('button', { name: /activar|ocultar/i })).toBeNull();
    expect(within(f).getByRole('button', { name: 'Restaurar JF-0009' })).toBeInTheDocument();
  });

  it('restaurar pide confirmación, llama al BFF y vuelve a pedir las listas', async () => {
    restaurarInmueble.mockResolvedValue(undefined);
    renderLista();
    abrirPapelera();
    await screen.findByText('JF-0009');
    const pedidasAntes = listarInmueblesAdmin.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar JF-0009' }));
    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('oculto');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Sí, restaurar' }));
    await waitFor(() => expect(restaurarInmueble).toHaveBeenCalledWith('p9'));
    expect(await screen.findByText(/JF-0009 se restauró/)).toBeInTheDocument();
    await waitFor(() =>
      expect(listarInmueblesAdmin.mock.calls.length).toBeGreaterThan(pedidasAntes),
    );
  });

  it('un 409 por bloqueo no se presenta como fotos faltantes', async () => {
    restaurarInmueble.mockRejectedValue(
      new ApiError({
        code: 'CONFLICT',
        message: 'El inmueble tiene una transición en curso',
        status: 409,
      }),
    );
    renderLista();
    abrirPapelera();
    await screen.findByText('JF-0009');
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar JF-0009' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, restaurar' }),
    );
    expect(await screen.findByText(/tiene otra operación en curso/)).toBeInTheDocument();
    expect(screen.queryByText(/fotos archivadas/)).toBeNull();
  });

  it('un 409 por archivos faltantes lo explica sin texto técnico', async () => {
    restaurarInmueble.mockRejectedValue(
      new ApiError({
        code: 'CONFLICT',
        message: 'Falta un derivado archivado para restaurar',
        status: 409,
      }),
    );
    renderLista();
    abrirPapelera();
    await screen.findByText('JF-0009');
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar JF-0009' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, restaurar' }),
    );
    expect(await screen.findByText(/faltan algunas de sus fotos archivadas/)).toBeInTheDocument();
    expect(screen.queryByText(/derivado/)).toBeNull();
  });

  it('un 404 avisa y vuelve a pedir la papelera', async () => {
    restaurarInmueble.mockRejectedValue(
      new ApiError({ code: 'PROPERTY_NOT_FOUND', message: 'Propiedad no encontrada', status: 404 }),
    );
    renderLista();
    abrirPapelera();
    await screen.findByText('JF-0009');
    const pedidasAntes = listarInmueblesAdmin.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar JF-0009' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, restaurar' }),
    );
    expect(await screen.findByText(/JF-0009 ya no existe/)).toBeInTheDocument();
    await waitFor(() =>
      expect(listarInmueblesAdmin.mock.calls.length).toBeGreaterThan(pedidasAntes),
    );
  });

  it('papelera vacía', async () => {
    listarInmueblesAdmin.mockImplementation((estado: string) =>
      Promise.resolve(estado === 'deleted' ? [] : [ACTIVO]),
    );
    renderLista();
    abrirPapelera();
    expect(await screen.findByText('La papelera está vacía.')).toBeInTheDocument();
  });
});
