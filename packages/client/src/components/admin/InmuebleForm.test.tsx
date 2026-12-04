import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import type { PropertyDetail } from '@jf/shared-types';
import { InmuebleForm } from '@/components/admin/InmuebleForm';
import { ApiError } from '@/lib/api-error';

const { crearInmueble, actualizarInmueble, eliminarInmueble, push } = vi.hoisted(() => ({
  crearInmueble: vi.fn(),
  actualizarInmueble: vi.fn(),
  eliminarInmueble: vi.fn(),
  push: vi.fn(),
}));
vi.mock('@/lib/admin-propiedades', () => ({ crearInmueble, actualizarInmueble, eliminarInmueble }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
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
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
  // jsdom no implementa document.fonts; el Textarea con autosize de Mantine lo escucha.
  if (!('fonts' in document)) {
    Object.defineProperty(document, 'fonts', {
      value: { addEventListener() {}, removeEventListener() {} },
    });
  }
});

beforeEach(() => {
  crearInmueble.mockReset();
  actualizarInmueble.mockReset();
  eliminarInmueble.mockReset();
  push.mockReset();
});
afterEach(cleanup);

const EXISTENTE = {
  id: 'p1',
  codigo: 'JF-0001',
  slug: 'apto-JF-0001',
  status: 'HIDDEN',
  operacion: 'VENTA',
  tipo: 'APARTAMENTO',
  titulo: { es: 'Apartamento en Laureles', en: '' },
  descripcion: { es: '', en: '' },
  precio: 350000000,
  departamento: 'Antioquia',
  municipio: 'Medellín',
  destacada: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
} as unknown as PropertyDetail;

function renderForm(props: Partial<React.ComponentProps<typeof InmuebleForm>> = {}) {
  return render(
    <MantineProvider>
      <InmuebleForm locale="es" {...props} />
    </MantineProvider>,
  );
}

/** Campo por su etiqueta; los obligatorios llevan « *» al final, así que se compara el inicio. */
const campo = (etiqueta: string | RegExp): HTMLElement => {
  const patron =
    typeof etiqueta === 'string'
      ? new RegExp(`^${etiqueta.replace(/[()]/g, '\\$&')}( \\*)?$`)
      : etiqueta;
  // El Select de Mantine etiqueta también su lista de opciones: se toma el input visible.
  const encontrado = screen
    .getAllByLabelText(patron)
    .find((el) => /^(INPUT|TEXTAREA)$/.test(el.tagName) && el.getAttribute('type') !== 'hidden');
  if (!encontrado) throw new Error(`Sin campo para ${String(patron)}`);
  return encontrado;
};

/** Mantine Select: se abre con un clic en su input y se elige la opción por su texto. */
function elegir(etiqueta: string, opcion: string) {
  fireEvent.click(campo(etiqueta));
  fireEvent.click(screen.getByRole('option', { name: opcion, hidden: true }));
}

const escribir = (etiqueta: string | RegExp, valor: string) =>
  fireEvent.change(campo(etiqueta), { target: { value: valor } });

const guardar = () => fireEvent.click(screen.getByRole('button', { name: /Guardar/ }));

describe('InmuebleForm | crear (AC4.1.2)', () => {
  it('al guardar vacío muestra los errores en español y no llama al backend', async () => {
    renderForm();
    guardar();
    expect(await screen.findByText('Escriba el título en español.')).toBeInTheDocument();
    expect(screen.getByText('Escriba el precio.')).toBeInTheDocument();
    expect(crearInmueble).not.toHaveBeenCalled();
  });

  it('crea con los datos y lleva al editor del inmueble nuevo', async () => {
    crearInmueble.mockResolvedValue({ ...EXISTENTE, id: 'nuevo' });
    renderForm();
    elegir('Operación', 'Venta');
    elegir('Tipo de inmueble', 'Casa');
    escribir('Título (español)', 'Casa en Envigado');
    elegir('Departamento', 'Antioquia');
    elegir('Municipio', 'Envigado');
    escribir(/Precio/, '450.000.000');
    guardar();
    await waitFor(() => expect(crearInmueble).toHaveBeenCalledTimes(1));
    expect(crearInmueble.mock.calls[0]?.[0]).toMatchObject({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa en Envigado' },
      municipio: 'Envigado',
      precio: 450000000,
    });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/es/admin/propiedades/nuevo'));
  });

  it('los municipios dependen del departamento', () => {
    renderForm();
    expect(campo('Municipio')).toBeDisabled();
    elegir('Departamento', 'Valle del Cauca');
    fireEvent.click(campo('Municipio'));
    expect(screen.getByRole('option', { name: 'Cali', hidden: true })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Envigado', hidden: true })).toBeNull();
  });

  it('el bloque de proyecto aparece solo con operación «Proyecto» (AC4.1.5)', () => {
    renderForm();
    expect(screen.queryByRole('group', { name: 'Proyecto sobre planos' })).toBeNull();
    elegir('Operación', 'Proyecto sobre planos');
    expect(screen.getByRole('group', { name: 'Proyecto sobre planos' })).toBeInTheDocument();
  });

  it('tiene título, descripción y acabados en español e inglés (AC4.1.4)', () => {
    renderForm();
    for (const nombre of ['Título', 'Descripción', 'Acabados']) {
      expect(campo(`${nombre} (español)`)).toBeInTheDocument();
      expect(campo(`${nombre} (inglés)`)).toBeInTheDocument();
    }
  });
});

describe('InmuebleForm | ayuda de traducción y estrato', () => {
  it('los campos en inglés avisan que, vacíos, se traducen solos al guardar (AC0.5.1)', () => {
    renderForm();
    const avisos = screen.getAllByText(
      'Opcional. Si lo deja vacío, se traduce automáticamente del español al guardar.',
    );
    expect(avisos).toHaveLength(3);
    expect(screen.queryByText(/el sitio en inglés muestra el español/)).toBeNull();
  });

  it('el estrato se elige de 1 a 6 y no admite texto libre', () => {
    renderForm();
    const estrato = campo('Estrato');
    expect(estrato).toHaveAttribute('readonly');
    fireEvent.click(estrato);
    const opciones = screen
      .getAllByRole('option', { hidden: true })
      .map((o) => o.textContent)
      .filter((t) => /^\d+$/.test(t ?? ''));
    expect(opciones).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('el estrato elegido se envía como número', async () => {
    crearInmueble.mockResolvedValue({ ...EXISTENTE, id: 'nuevo' });
    renderForm();
    elegir('Operación', 'Venta');
    elegir('Tipo de inmueble', 'Casa');
    escribir('Título (español)', 'Casa en Envigado');
    elegir('Departamento', 'Antioquia');
    elegir('Municipio', 'Envigado');
    escribir(/Precio/, '450.000.000');
    elegir('Estrato', '4');
    guardar();
    await waitFor(() => expect(crearInmueble).toHaveBeenCalledTimes(1));
    expect(crearInmueble.mock.calls[0]?.[0]).toMatchObject({ estrato: 4 });
  });

  it('un inmueble existente muestra su estrato elegido', () => {
    renderForm({ inmueble: { ...EXISTENTE, estrato: 3 } as PropertyDetail });
    expect(campo('Estrato')).toHaveValue('3');
  });
});

describe('InmuebleForm | editar (AC4.1.6, AC4.1.8)', () => {
  it('muestra el código y lo que falta para publicar', () => {
    renderForm({ inmueble: EXISTENTE });
    expect(screen.getByText('JF-0001')).toBeInTheDocument();
    const aviso = screen.getByRole('status');
    expect(within(aviso).getByText(/Al menos una foto/)).toBeInTheDocument();
  });

  it('guarda con PUT y confirma', async () => {
    actualizarInmueble.mockResolvedValue({
      ...EXISTENTE,
      precio: 360000000,
      updatedAt: '2026-12-03T10:00:00.000Z',
    });
    renderForm({ inmueble: EXISTENTE });
    escribir(/Precio/, '360000000');
    guardar();
    await waitFor(() => expect(actualizarInmueble).toHaveBeenCalledTimes(1));
    const [id, cuerpo, updatedAt] = actualizarInmueble.mock.calls[0]!;
    expect(id).toBe('p1');
    expect(cuerpo).toMatchObject({ precio: 360000000 });
    expect(updatedAt).toBe('2026-12-02T10:00:00.000Z');
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
  });

  it('ante un conflicto (409) avisa y conserva lo escrito', async () => {
    actualizarInmueble.mockRejectedValue(
      new ApiError({ code: 'CONFLICT', message: 'x', status: 409 }),
    );
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Título nuevo sin guardar');
    guardar();
    expect(await screen.findByRole('alert')).toHaveTextContent(/otra persona/i);
    expect(campo('Título (español)')).toHaveValue('Título nuevo sin guardar');
  });
});

describe('InmuebleForm | fotos y publicación (US4.2, AC4.1.6)', () => {
  it('tiene la sección de fotos', () => {
    renderForm({ inmueble: EXISTENTE });
    expect(screen.getByRole('group', { name: 'Fotos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Elegir fotos/ })).toBeInTheDocument();
  });

  it('si al guardar el backend lo publica, lo muestra como activo y lo avisa', async () => {
    actualizarInmueble.mockResolvedValue({
      ...EXISTENTE,
      status: 'ACTIVE',
      updatedAt: '2026-12-03T10:00:00.000Z',
    });
    renderForm({ inmueble: EXISTENTE });
    guardar();
    expect(await screen.findByText(/Publicado: ya aparece en el sitio/)).toBeInTheDocument();
    expect(screen.getByText('Activo')).toBeInTheDocument();
  });
});

describe('InmuebleForm | eliminar (AC4.1.7)', () => {
  const botonEliminar = () => screen.getByRole('button', { name: 'Eliminar inmueble' });

  it('al crear no hay botón de eliminar', () => {
    renderForm();
    expect(screen.queryByRole('button', { name: 'Eliminar inmueble' })).toBeNull();
  });

  it('pide confirmación; «Cancelar» no elimina', async () => {
    renderForm({ inmueble: EXISTENTE });
    fireEvent.click(botonEliminar());
    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent(/JF-0001/);
    expect(dialogo).toHaveTextContent(/dejará de aparecer en el sitio/i);
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(eliminarInmueble).not.toHaveBeenCalled();
  });

  it('al confirmar elimina y vuelve al listado', async () => {
    eliminarInmueble.mockResolvedValue(undefined);
    renderForm({ inmueble: EXISTENTE });
    fireEvent.click(botonEliminar());
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, eliminar' }),
    );
    await waitFor(() => expect(eliminarInmueble).toHaveBeenCalledWith('p1'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/es/admin/propiedades'));
  });

  it('si falla, avisa en español y no navega', async () => {
    eliminarInmueble.mockRejectedValue(new Error('red'));
    renderForm({ inmueble: EXISTENTE });
    fireEvent.click(botonEliminar());
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, eliminar' }),
    );
    expect(
      await screen.findByText('No se pudo eliminar el inmueble. Intente de nuevo.'),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
