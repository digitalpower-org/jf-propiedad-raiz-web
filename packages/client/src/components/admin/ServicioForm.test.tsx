import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import type { Service } from '@jf/shared-types';
import { ServicioForm } from '@/components/admin/ServicioForm';
import { EditarServicio } from '@/components/admin/EditarServicio';
import { ApiError } from '@/lib/api-error';

const {
  crearServicio,
  actualizarServicio,
  eliminarServicio,
  listarServiciosAdmin,
  obtenerServicioAdmin,
  push,
} = vi.hoisted(() => ({
  crearServicio: vi.fn(),
  actualizarServicio: vi.fn(),
  eliminarServicio: vi.fn(),
  listarServiciosAdmin: vi.fn(),
  obtenerServicioAdmin: vi.fn(),
  push: vi.fn(),
}));
vi.mock('@/lib/admin-servicios', async (original) => ({
  ...(await original<typeof import('@/lib/admin-servicios')>()),
  crearServicio,
  actualizarServicio,
  eliminarServicio,
  listarServiciosAdmin,
  obtenerServicioAdmin,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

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
  // jsdom no implementa document.fonts; el Textarea con autosize de Mantine lo escucha.
  if (!('fonts' in document)) {
    Object.defineProperty(document, 'fonts', {
      value: { addEventListener() {}, removeEventListener() {} },
    });
  }
});

const SERVICIO = {
  id: 's1',
  slug: 'diseno',
  status: 'HIDDEN',
  titulo: { es: 'Diseño', en: 'Design' },
  resumen: { es: 'Planos', en: 'Plans', enPendiente: true },
  cuerpo: { es: 'Uno.\n\nDos.', en: 'One.\n\nTwo.' },
  fotos: [],
  orden: 0,
  updatedAt: '2026-12-05T10:00:00.000Z',
} as unknown as Service;

beforeEach(() => {
  for (const f of [
    crearServicio,
    actualizarServicio,
    eliminarServicio,
    listarServiciosAdmin,
    obtenerServicioAdmin,
    push,
  ])
    f.mockReset();
});
afterEach(cleanup);

const renderForm = (servicio?: Service) =>
  render(
    <MantineProvider>
      <ServicioForm locale="es" {...(servicio ? { servicio } : {})} />
    </MantineProvider>,
  );
const campo = (etiqueta: string) =>
  screen.getByRole('textbox', { name: new RegExp(`^${etiqueta}`) });
const escribir = (etiqueta: string, valor: string) =>
  fireEvent.change(campo(etiqueta), { target: { value: valor } });

describe('ServicioForm | crear (AC4.4.1)', () => {
  it('sin datos muestra los errores en español y no llama al backend', async () => {
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Crear servicio' }));
    expect(await screen.findByText('Escriba el título.')).toBeInTheDocument();
    expect(screen.getByText('Escriba el resumen.')).toBeInTheDocument();
    expect(screen.getByText('Escriba la descripción del servicio.')).toBeInTheDocument();
    expect(crearServicio).not.toHaveBeenCalled();
  });

  it('crea al final de la lista, solo en español, y lleva al editor del nuevo', async () => {
    listarServiciosAdmin.mockResolvedValue([{ orden: 0 }, { orden: 3 }]);
    crearServicio.mockResolvedValue({ ...SERVICIO, id: 'nuevo' });
    renderForm();
    expect(screen.getByText(/Se guarda oculto/)).toBeInTheDocument();
    escribir('Título', 'Interventoría');
    escribir('Resumen', 'Supervisión de obras');
    escribir('Descripción', 'Acompañamos la obra.');
    fireEvent.click(screen.getByRole('button', { name: 'Crear servicio' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/es/admin/servicios/nuevo'));
    expect(crearServicio).toHaveBeenCalledWith({
      titulo: { es: 'Interventoría' },
      resumen: { es: 'Supervisión de obras' },
      cuerpo: { es: 'Acompañamos la obra.' },
      fotos: [],
      orden: 4,
    });
  });

  it('no pide campos en inglés ni interruptores de traducción (AC4.4.7)', () => {
    renderForm();
    expect(screen.queryByText(/inglés\)/)).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
  });
});

describe('ServicioForm | editar (AC4.4.2, AC4.4.7)', () => {
  it('muestra el estado, el slug y el estado de la traducción de cada campo', () => {
    renderForm(SERVICIO);
    expect(screen.getByText('Oculto')).toBeInTheDocument();
    expect(screen.getByText('/servicios/diseno')).toBeInTheDocument();
    expect(screen.getByText('Inglés: Actualizada.')).toBeInTheDocument();
    expect(screen.getByText(/Inglés: Pendiente\./)).toBeInTheDocument();
  });

  it('al cambiar el español avisa que el inglés se actualizará al guardar', () => {
    renderForm(SERVICIO);
    escribir('Título', 'Diseño y licencias');
    expect(screen.getByText('Inglés: se actualizará al guardar.')).toBeInTheDocument();
  });

  it('guarda con updatedAt y muestra el resultado de la traducción', async () => {
    actualizarServicio.mockResolvedValue({
      ...SERVICIO,
      titulo: { es: 'Diseño y licencias', en: 'Design and permits' },
      resumen: { es: 'Planos', en: 'Plans' },
      updatedAt: '2026-12-05T11:00:00.000Z',
    });
    renderForm(SERVICIO);
    escribir('Título', 'Diseño y licencias');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Cambios guardados. Traducción al inglés: Actualizada.',
    );
    expect(actualizarServicio).toHaveBeenCalledWith(
      's1',
      expect.objectContaining({ titulo: { es: 'Diseño y licencias' } }),
      '2026-12-05T10:00:00.000Z',
    );
  });

  it('si quedan traducciones pendientes, lo dice', async () => {
    actualizarServicio.mockResolvedValue(SERVICIO);
    renderForm(SERVICIO);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Pendiente en 1 campo');
  });

  it('ante un conflicto (409) avisa y conserva lo escrito', async () => {
    actualizarServicio.mockRejectedValue(
      new ApiError({ code: 'CONFLICT', message: 'x', status: 409 }),
    );
    renderForm(SERVICIO);
    escribir('Título', 'Sin guardar');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Otra persona guardó cambios/);
    expect(campo('Título')).toHaveValue('Sin guardar');
  });

  it.each([
    [
      new ApiError({ code: 'VALIDATION_ERROR', message: 'x', status: 422 }),
      /rechazó algunos datos/,
    ],
    [new Error('red'), /Revise su conexión/],
  ])('otros errores al guardar se explican en español', async (error, mensaje) => {
    actualizarServicio.mockRejectedValue(error);
    renderForm(SERVICIO);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(mensaje);
  });
});

describe('ServicioForm | eliminar y salir (AC4.4.4)', () => {
  it('eliminar pide confirmación en un modal y vuelve a la lista', async () => {
    eliminarServicio.mockResolvedValue(undefined);
    renderForm(SERVICIO);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar servicio' }));
    const modal = await screen.findByRole('dialog', { name: '¿Eliminar «Diseño»?' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/es/admin/servicios'));
    expect(eliminarServicio).toHaveBeenCalledWith('s1');
  });

  it('si eliminar falla, lo dice dentro del modal', async () => {
    eliminarServicio.mockRejectedValue(new Error('500'));
    renderForm(SERVICIO);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar servicio' }));
    const modal = await screen.findByRole('dialog');
    fireEvent.click(within(modal).getByRole('button', { name: 'Sí, eliminar' }));
    expect(
      await within(modal).findByText('No se pudo eliminar el servicio. Intente de nuevo.'),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it('volver con cambios sin guardar pide confirmación; sin cambios no', async () => {
    renderForm(SERVICIO);
    const volver = () => screen.getByRole('link', { name: 'Volver a servicios' });
    const limpio = new MouseEvent('click', { bubbles: true, cancelable: true });
    volver().dispatchEvent(limpio);
    expect(limpio.defaultPrevented).toBe(false);

    escribir('Resumen', 'Otro');
    fireEvent.click(volver());
    const modal = await screen.findByRole('dialog', { name: '¿Salir sin guardar?' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salir sin guardar' }));
    expect(push).toHaveBeenCalledWith('/es/admin/servicios');
  });
});

describe('ServicioForm | cancelar en los modales', () => {
  it('«Seguir editando» cierra el modal y conserva lo escrito', async () => {
    renderForm(SERVICIO);
    escribir('Resumen', 'Otro');
    fireEvent.click(screen.getByRole('link', { name: 'Volver a servicios' }));
    const modal = await screen.findByRole('dialog', { name: '¿Salir sin guardar?' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Seguir editando' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(push).not.toHaveBeenCalled();
    expect(campo('Resumen')).toHaveValue('Otro');
  });

  it('«Cancelar» en eliminar no borra nada', async () => {
    renderForm(SERVICIO);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar servicio' }));
    const modal = await screen.findByRole('dialog');
    fireEvent.click(within(modal).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(eliminarServicio).not.toHaveBeenCalled();
  });
});

describe('EditarServicio', () => {
  const renderEditar = () =>
    render(
      <MantineProvider>
        <EditarServicio locale="es" id="s1" />
      </MantineProvider>,
    );

  it('carga el servicio (también oculto) y muestra el editor', async () => {
    obtenerServicioAdmin.mockResolvedValue(SERVICIO);
    renderEditar();
    expect(await screen.findByRole('heading', { name: 'Editar servicio' })).toBeInTheDocument();
    expect(obtenerServicioAdmin).toHaveBeenCalledWith('s1');
  });

  it('si no existe o fue eliminado, lo dice', async () => {
    obtenerServicioAdmin.mockRejectedValue(
      new ApiError({ code: 'SERVICE_NOT_FOUND', message: 'x', status: 404 }),
    );
    renderEditar();
    expect(await screen.findByText('Este servicio no existe o fue eliminado.')).toBeInTheDocument();
  });

  it('si falla la carga, ofrece reintentar', async () => {
    obtenerServicioAdmin.mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce(SERVICIO);
    renderEditar();
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Editar servicio' })).toBeInTheDocument();
  });
});
