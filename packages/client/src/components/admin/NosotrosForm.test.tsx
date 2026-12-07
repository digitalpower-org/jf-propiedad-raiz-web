import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { NosotrosForm } from '@/components/admin/NosotrosForm';
import { ApiError } from '@/lib/api-error';
import type { AboutAdmin } from '@/lib/admin-nosotros';

const { guardarNosotros } = vi.hoisted(() => ({ guardarNosotros: vi.fn() }));
vi.mock('@/lib/admin-nosotros', async (original) => ({
  ...(await original<typeof import('@/lib/admin-nosotros')>()),
  guardarNosotros,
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
  if (!('fonts' in document)) {
    Object.defineProperty(document, 'fonts', {
      value: { addEventListener() {}, removeEventListener() {} },
    });
  }
});
beforeEach(() => {
  guardarNosotros.mockReset();
});
afterEach(cleanup);

const ABOUT: AboutAdmin = {
  titulo: { es: 'JF PROPIEDAD RAÍZ SAS', en: 'JF PROPIEDAD RAÍZ SAS' },
  extracto: { es: 'Extracto', en: 'Excerpt' },
  secciones: [
    { id: 's1', titulo: { es: 'Misión', en: 'Mission' }, cuerpo: { es: 'Uno', en: 'One' } },
    { id: 's2', titulo: { es: 'Visión', en: 'Vision' }, cuerpo: { es: 'Dos', en: 'Two' } },
  ],
  equipo: [],
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const renderForm = () =>
  render(
    <MantineProvider>
      <NosotrosForm about={ABOUT} />
    </MantineProvider>,
  );

const titulosSeccion = () =>
  screen.getAllByLabelText(/Título de la sección/).map((el) => (el as HTMLInputElement).value);

describe('NosotrosForm (US4.5)', () => {
  it('muestra el contador del extracto (AC4.5.1)', () => {
    renderForm();
    expect(screen.getByText('8 / 500 caracteres')).toBeInTheDocument();
  });

  it('reordena y quita secciones', () => {
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Mover sección 1 abajo' }));
    expect(titulosSeccion()).toEqual(['Visión', 'Misión']);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar sección 1' }));
    expect(titulosSeccion()).toEqual(['Misión']);
  });

  it('agrega un integrante y no guarda si faltan nombre y cargo', async () => {
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Agregar integrante' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Escriba el nombre.')).toBeInTheDocument();
    expect(guardarNosotros).not.toHaveBeenCalled();
  });

  it('no deja guardar un extracto de más de 500 caracteres (AC4.5.3)', async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText(/Extracto/), { target: { value: 'x'.repeat(501) } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/no puede pasar de 500/)).toBeInTheDocument();
    expect(guardarNosotros).not.toHaveBeenCalled();
  });

  it('guarda con el updatedAt cargado y muestra el estado de la traducción (AC4.5.4)', async () => {
    guardarNosotros.mockResolvedValue({
      ...ABOUT,
      extracto: { es: 'Nuevo', en: '', enPendiente: true },
      updatedAt: '2026-12-02T00:00:00.000Z',
    });
    renderForm();
    fireEvent.change(screen.getByLabelText(/Extracto/), { target: { value: 'Nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardarNosotros).toHaveBeenCalledTimes(1));
    const [cuerpo, updatedAt] = guardarNosotros.mock.calls[0]!;
    expect(updatedAt).toBe('2026-12-01T00:00:00.000Z');
    expect(cuerpo.extracto).toEqual({ es: 'Nuevo' });
    expect(await screen.findByText(/Pendiente en 1 campo/)).toBeInTheDocument();
  });

  it('el segundo guardado usa el updatedAt nuevo', async () => {
    guardarNosotros.mockResolvedValue({ ...ABOUT, updatedAt: '2026-12-02T00:00:00.000Z' });
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/Traducción al inglés: Actualizada/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardarNosotros).toHaveBeenCalledTimes(2));
    expect(guardarNosotros.mock.calls[1]![1]).toBe('2026-12-02T00:00:00.000Z');
  });

  it('ante un conflicto conserva lo escrito y lo explica (AC4.5.5)', async () => {
    guardarNosotros.mockImplementation(async () => {
      throw new ApiError({ code: 'CONFLICT', message: 'conflicto', status: 409 });
    });
    renderForm();
    fireEvent.change(screen.getByLabelText(/Extracto/), { target: { value: 'Mi texto' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/Otra persona guardó cambios/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Extracto/)).toHaveValue('Mi texto');
  });
});
