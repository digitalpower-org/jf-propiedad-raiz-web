import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import type { PropertyDetail } from '@jf/shared-types';
import { InmuebleForm } from '@/components/admin/InmuebleForm';
import { ApiError } from '@/lib/api-error';
import { setLocale } from '@/test/setup';
import { simularConexion } from '@/test/conexion';
import { clienteAdmin } from '@/lib/admin-query-client';

const { crearInmueble, actualizarInmueble, eliminarInmueble, activarInmueble, push } = vi.hoisted(
  () => ({
    crearInmueble: vi.fn(),
    actualizarInmueble: vi.fn(),
    eliminarInmueble: vi.fn(),
    activarInmueble: vi.fn(),
    push: vi.fn(),
  }),
);
vi.mock('@/lib/admin-propiedades', () => ({
  crearInmueble,
  actualizarInmueble,
  eliminarInmueble,
  activarInmueble,
}));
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
  activarInmueble.mockReset();
  push.mockReset();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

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

/** Botón de guardar que no cambia el estado: «Guardar» al crear o si está activo, «Guardar sin activar» si está oculto. */
const guardar = () =>
  fireEvent.click(screen.getByRole('button', { name: /^Guardar( sin activar)?$/ }));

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
    const aviso = screen
      .getAllByRole('status')
      .find((el) => /Al menos una foto/.test(el.textContent ?? ''));
    expect(aviso).toBeDefined();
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
    expect(await screen.findByText('Cambios guardados. Sigue oculto.')).toBeInTheDocument();
    expect(activarInmueble).not.toHaveBeenCalled();
  });

  it('los montos solo admiten cifras y se muestran con separador de miles (AC4.1.12)', () => {
    renderForm({ inmueble: EXISTENTE });
    escribir(/Administración/, 'hola');
    expect(campo(/Administración/)).toHaveValue('');
    escribir(/Predial/, '2500000');
    expect(campo(/Predial/)).toHaveValue('2.500.000');
  });

  it.each([
    ['Condición', 'Obra gris', { condicion: 'OBRA_GRIS' }, { condicion: null }],
    ['Estrato', '4', { estrato: 4 }, { estrato: null }],
  ] as const)(
    '%s: elegir de nuevo la misma opción la quita a la vista y al guardar (AC4.1.13)',
    async (etiqueta, opcion, guardado, enviado) => {
      actualizarInmueble.mockResolvedValue(EXISTENTE);
      renderForm({ inmueble: { ...EXISTENTE, ...guardado } as PropertyDetail });
      expect(campo(etiqueta)).toHaveValue(opcion);
      elegir(etiqueta, opcion);
      await waitFor(() => expect(campo(etiqueta)).toHaveValue(''));
      guardar();
      await waitFor(() => expect(actualizarInmueble).toHaveBeenCalledTimes(1));
      expect(actualizarInmueble.mock.calls[0]![1]).toMatchObject(enviado);
    },
  );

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

  const COMPLETO = {
    ...EXISTENTE,
    fotos: [{ derivados: [{ clave: 'p1/a-640.webp', ancho: 640, alto: 480 }] }],
  } as unknown as PropertyDetail;

  it('oculto y completo: «Guardar y activar» guarda y luego activa', async () => {
    actualizarInmueble.mockResolvedValue({ ...COMPLETO, updatedAt: '2026-12-03T10:00:00.000Z' });
    activarInmueble.mockResolvedValue(undefined);
    renderForm({ inmueble: COMPLETO });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y activar' }));
    await waitFor(() => expect(activarInmueble).toHaveBeenCalledWith('p1'));
    expect(actualizarInmueble).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Publicado: ya aparece en el sitio/)).toBeInTheDocument();
    expect(screen.getByText('Activo')).toBeInTheDocument();
  });

  it('oculto e incompleto: «Guardar y activar» está deshabilitado', () => {
    renderForm({ inmueble: EXISTENTE });
    expect(screen.getByRole('button', { name: 'Guardar y activar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Guardar sin activar' })).toBeEnabled();
  });

  it('activo: solo «Guardar» y no lo deja quedar incompleto', async () => {
    renderForm({ inmueble: { ...COMPLETO, status: 'ACTIVE' } as PropertyDetail });
    expect(screen.queryByRole('button', { name: 'Guardar y activar' })).toBeNull();
    escribir('Título (español)', '');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/Falta para mantenerlo publicado/)).toBeInTheDocument();
    expect(actualizarInmueble).not.toHaveBeenCalled();
  });
});

describe('InmuebleForm | videos y panorámicas (US4.3)', () => {
  const VIDEO = 'https://youtu.be/dQw4w9WgXcQ';
  const agregarVideo = () => screen.getByRole('button', { name: 'Agregar video' });

  it('son bloques aparte de las fotos (AC4.3.6)', () => {
    renderForm({ inmueble: EXISTENTE });
    expect(screen.getByRole('group', { name: 'Videos de YouTube' })).toBeInTheDocument();
    const panoramicas = screen.getByRole('group', { name: 'Panorámicas 360°' });
    expect(within(panoramicas).getByRole('button', { name: 'Subir panorámica' })).toBeEnabled();
    const fotos = screen.getByRole('group', { name: 'Fotos' });
    expect(within(fotos).queryByRole('button', { name: 'Subir panorámica' })).toBeNull();
  });

  it('admite hasta 2 enlaces y valida el formato en español (AC4.3.1, AC4.3.2)', async () => {
    renderForm({ inmueble: EXISTENTE });
    fireEvent.click(agregarVideo());
    fireEvent.click(agregarVideo());
    expect(agregarVideo()).toBeDisabled();
    escribir('Video 1', VIDEO);
    escribir('Video 2', 'https://vimeo.com/123');
    guardar();
    expect(await screen.findByText(/^Use un enlace de YouTube/)).toBeInTheDocument();
    expect(actualizarInmueble).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar video 2' }));
    expect(agregarVideo()).toBeEnabled();
  });

  it('guarda los videos nuevos en el PUT', async () => {
    actualizarInmueble.mockResolvedValue({ ...EXISTENTE, videos: [VIDEO] });
    renderForm({ inmueble: EXISTENTE });
    fireEvent.click(agregarVideo());
    escribir('Video 1', VIDEO);
    guardar();
    await waitFor(() => expect(actualizarInmueble).toHaveBeenCalledTimes(1));
    expect(actualizarInmueble.mock.calls[0]![1]).toMatchObject({ videos: [VIDEO], panoramas: [] });
  });

  it('si el video no existe o es privado, marca ese enlace y lo explica (AC4.3.1)', async () => {
    const motivo = 'El video no existe o es privado.';
    actualizarInmueble.mockRejectedValue(
      new ApiError({
        code: 'VALIDATION_ERROR',
        message: 'x',
        status: 422,
        details: [{ field: 'videos.1', issue: motivo }],
      }),
    );
    renderForm({ inmueble: { ...EXISTENTE, videos: [VIDEO] } });
    fireEvent.click(agregarVideo());
    escribir('Video 2', 'https://youtu.be/aaaaaaaaaaa');
    guardar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Video 2: ' + motivo);
    expect(campo('Video 2')).toHaveAttribute('aria-invalid', 'true');
    expect(campo('Video 1')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('carga los videos guardados', () => {
    renderForm({ inmueble: { ...EXISTENTE, videos: [VIDEO] } });
    expect(campo('Video 1')).toHaveValue(VIDEO);
  });
});

describe('InmuebleForm | traducción automática (AC4.1.4, AC0.5.6, AC0.5.11)', () => {
  const GUARDADO = {
    ...EXISTENTE,
    titulo: { es: 'Apartamento en Laureles', en: 'Apartment in Laureles' },
    descripcion: { es: 'Luminoso', en: '', enPendiente: true },
  } as unknown as PropertyDetail;
  const interruptor = (nombre: string) =>
    screen.getByRole('switch', { name: `Traducción automática: ${nombre}` });

  it('cada campo guardado muestra su estado y su interruptor, encendido por defecto', () => {
    renderForm({ inmueble: GUARDADO });
    expect(screen.getByText('Inglés: Actualizada')).toBeInTheDocument();
    expect(screen.getByText('Inglés: Pendiente')).toBeInTheDocument();
    expect(interruptor('Título')).toBeChecked();
    expect(interruptor('Acabados')).toBeChecked();
  });

  it('apagar un campo cambia la ayuda del inglés y envía autoTranslate: false', async () => {
    actualizarInmueble.mockResolvedValue(GUARDADO);
    renderForm({ inmueble: GUARDADO });
    fireEvent.click(interruptor('Título'));
    expect(
      screen.getByText('Traducción automática apagada: escriba el inglés a mano.'),
    ).toBeInTheDocument();
    guardar();
    await waitFor(() => expect(actualizarInmueble).toHaveBeenCalledTimes(1));
    expect(actualizarInmueble.mock.calls[0]![1]).toMatchObject({
      titulo: { es: 'Apartamento en Laureles', en: 'Apartment in Laureles', autoTranslate: false },
    });
    expect(actualizarInmueble.mock.calls[0]![1].descripcion).not.toHaveProperty('autoTranslate');
  });

  it('el interruptor global apaga y enciende todos los campos', () => {
    renderForm({ inmueble: GUARDADO });
    const global = screen.getByRole('switch', {
      name: /Traducir automáticamente todos los campos/,
    });
    expect(global).toBeChecked();
    fireEvent.click(global);
    expect(interruptor('Título')).not.toBeChecked();
    expect(interruptor('Descripción')).not.toBeChecked();
    expect(global).not.toBeChecked();
    fireEvent.click(global);
    expect(interruptor('Acabados')).toBeChecked();
  });

  it('con campos «Pendiente», «Reintentar traducción» guarda y los nombra', async () => {
    actualizarInmueble.mockResolvedValue({
      ...GUARDADO,
      descripcion: { es: 'Luminoso', en: 'Bright' },
    });
    renderForm({ inmueble: GUARDADO });
    const aviso = screen.getByRole('status', { name: 'Traducción al inglés pendiente' });
    expect(aviso).toHaveTextContent('Quedó pendiente en: Descripción.');
    fireEvent.click(within(aviso).getByRole('button', { name: 'Reintentar traducción' }));
    await waitFor(() => expect(actualizarInmueble).toHaveBeenCalledTimes(1));
    // Tras guardar, el inglés quedó al día: el aviso desaparece.
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Traducción al inglés pendiente' })).toBeNull(),
    );
  });

  it('un campo pendiente con la traducción apagada no se ofrece para reintentar', () => {
    renderForm({ inmueble: GUARDADO });
    fireEvent.click(interruptor('Descripción'));
    expect(screen.queryByRole('button', { name: 'Reintentar traducción' })).toBeNull();
  });
});

describe('InmuebleForm | volver al listado', () => {
  const volver = () => screen.getByRole('link', { name: 'Volver a inmuebles' });

  it('enlaza al listado del panel', () => {
    renderForm({ inmueble: EXISTENTE });
    expect(volver()).toHaveAttribute('href', '/es/admin/propiedades');
  });

  it('con cambios sin guardar pide confirmación en un modal y, si sigue editando, no sale', async () => {
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Cambio sin guardar');
    const evento = new MouseEvent('click', { bubbles: true, cancelable: true });
    volver().dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
    const modal = await screen.findByRole('dialog', { name: '¿Salir sin guardar?' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Seguir editando' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(push).not.toHaveBeenCalled();
    expect(campo('Título (español)')).toHaveValue('Cambio sin guardar');
  });

  it('«Salir sin guardar» vuelve al listado', async () => {
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Cambio sin guardar');
    fireEvent.click(volver());
    const modal = await screen.findByRole('dialog', { name: '¿Salir sin guardar?' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salir sin guardar' }));
    expect(push).toHaveBeenCalledWith('/es/admin/propiedades');
  });

  it('sin cambios no pregunta', () => {
    renderForm({ inmueble: EXISTENTE });
    const evento = new MouseEvent('click', { bubbles: true, cancelable: true });
    volver().dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('InmuebleForm | puntos de interés (AC2.4.4, AC4.1.3)', () => {
  const agregar = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Agregar punto de interés' }));

  it('agrega un punto con categoría y detalle, y lo envía al guardar', async () => {
    actualizarInmueble.mockResolvedValue({ ...EXISTENTE, updatedAt: '2026-12-03T10:00:00.000Z' });
    renderForm({ inmueble: EXISTENTE });
    agregar();
    elegir('Categoría', 'Salud');
    escribir('Detalle (español)', 'Hospital a 10 minutos');
    guardar();
    await waitFor(() => expect(actualizarInmueble).toHaveBeenCalledTimes(1));
    expect(actualizarInmueble.mock.calls[0]![1]).toMatchObject({
      puntosInteres: [{ categoria: 'SALUD', etiqueta: { es: 'Hospital a 10 minutos' } }],
    });
  });

  it('un ítem personalizado sin texto no se guarda', async () => {
    renderForm({ inmueble: EXISTENTE });
    agregar();
    elegir('Categoría', 'Otro');
    guardar();
    expect(await screen.findByText('Escriba el punto de interés en español.')).toBeInTheDocument();
    expect(actualizarInmueble).not.toHaveBeenCalled();
  });

  it('una fila nueva no trae categoría: hay que elegirla', async () => {
    renderForm({ inmueble: EXISTENTE });
    agregar();
    expect(campo('Categoría')).toHaveValue('');
    guardar();
    expect(await screen.findByText('Elija la categoría.')).toBeInTheDocument();
    expect(actualizarInmueble).not.toHaveBeenCalled();
  });

  it('quita un punto', () => {
    renderForm({
      inmueble: { ...EXISTENTE, puntosInteres: [{ etiqueta: { es: 'Parque', en: 'Park' } }] },
    });
    expect(campo('Punto de interés (español)')).toHaveValue('Parque');
    fireEvent.click(screen.getByRole('button', { name: 'Quitar punto de interés 1' }));
    expect(screen.queryByLabelText(/Punto de interés \(español\)/)).not.toBeInTheDocument();
  });

  it('tras guardar muestra la traducción del backend y no pide confirmar al volver', async () => {
    actualizarInmueble.mockResolvedValue({
      ...EXISTENTE,
      puntosInteres: [{ etiqueta: { es: 'Parque', en: 'Park' } }],
      updatedAt: '2026-12-03T10:00:00.000Z',
    });
    const confirmar = vi.spyOn(window, 'confirm');
    renderForm({ inmueble: EXISTENTE });
    agregar();
    elegir('Categoría', 'Otro');
    escribir('Punto de interés (español)', 'Parque');
    guardar();
    await waitFor(() => expect(campo('Punto de interés (inglés)')).toHaveValue('Park'));
    fireEvent.click(screen.getByRole('link', { name: 'Volver a inmuebles' }));
    expect(confirmar).not.toHaveBeenCalled();
    confirmar.mockRestore();
  });
});

describe('InmuebleForm | vistas previas (AC4.1.9)', () => {
  afterEach(() => setLocale('es'));
  const pestana = (nombre: string) => fireEvent.click(screen.getByRole('tab', { name: nombre }));

  it('tiene las pestañas Editar, Ver tarjeta y Ver ficha', () => {
    renderForm({ inmueble: EXISTENTE });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Editar',
      'Ver tarjeta',
      'Ver ficha',
    ]);
  });

  it('la ficha muestra lo escrito aunque no esté guardado', async () => {
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Apartamento remodelado');
    pestana('Ver ficha');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Apartamento remodelado' }),
    ).toBeInTheDocument();
    expect(actualizarInmueble).not.toHaveBeenCalled();
  });

  it('la tarjeta enlaza a la ficha pero la vista previa no navega', async () => {
    renderForm({ inmueble: EXISTENTE });
    pestana('Ver tarjeta');
    const enlace = await screen.findByRole('link', { name: 'Detalles' });
    const evento = new MouseEvent('click', { bubbles: true, cancelable: true });
    enlace.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
  });

  it('en EN muestra el inglés y avisa qué se traducirá al guardar', async () => {
    renderForm({ inmueble: EXISTENTE });
    escribir('Descripción (español)', 'Vista a la montaña');
    pestana('Ver ficha');
    fireEvent.click(await screen.findByText('EN'));
    expect(
      await screen.findByText(/se traducirá automáticamente: Título, Descripción\./),
    ).toBeInTheDocument();
  });

  it('sin lo mínimo dice qué falta', () => {
    renderForm();
    pestana('Ver ficha');
    expect(screen.getByText('Falta para ver la vista previa')).toBeInTheDocument();
  });

  it('al guardar con errores desde una vista previa vuelve a «Editar»', async () => {
    renderForm({ inmueble: EXISTENTE });
    escribir(/Precio/, 'abc');
    pestana('Ver tarjeta');
    guardar();
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Editar' })).toHaveAttribute('aria-selected', 'true'),
    );
    expect(actualizarInmueble).not.toHaveBeenCalled();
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
      await screen.findByText(`No se pudo eliminar ${EXISTENTE.codigo}. Intente de nuevo.`),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it('avisa que pasa a la papelera por 30 días (AC4.1.7)', async () => {
    renderForm({ inmueble: EXISTENTE });
    fireEvent.click(botonEliminar());
    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent(/papelera/);
    expect(dialogo).toHaveTextContent(/30 días/);
  });

  it('un 409 se explica como operación en curso, sin texto técnico ni éxito', async () => {
    eliminarInmueble.mockRejectedValue(
      new ApiError({ code: 'CONFLICT', message: 'Lease vencido', status: 409 }),
    );
    renderForm({ inmueble: EXISTENTE });
    fireEvent.click(botonEliminar());
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, eliminar' }),
    );
    expect(await screen.findByText(/tiene otra operación en curso/)).toBeInTheDocument();
    expect(screen.queryByText(/Lease/)).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });
});

describe('InmuebleForm | borrador local (AC7.5.5)', () => {
  const CLAVE = 'jf:borrador-inmueble:p1';
  const guardadoLocal = () => JSON.parse(localStorage.getItem(CLAVE) ?? 'null');

  it('guarda lo no guardado en el navegador y lo quita al guardar con éxito', async () => {
    actualizarInmueble.mockResolvedValue({
      ...EXISTENTE,
      titulo: { es: 'Apartamento renovado', en: 'Renovated apartment' },
      updatedAt: '2026-12-03T10:00:00.000Z',
    });
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Apartamento renovado');
    await waitFor(() => expect(guardadoLocal()?.valores.titulo.es).toBe('Apartamento renovado'));
    expect(guardadoLocal().baseUpdatedAt).toBe(EXISTENTE.updatedAt);

    guardar();
    await waitFor(() => expect(actualizarInmueble).toHaveBeenCalled());
    await waitFor(() => expect(localStorage.getItem(CLAVE)).toBeNull());
  });

  it('al volver ofrece recuperar los cambios sin guardar', async () => {
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Título a medias');
    await waitFor(() => expect(guardadoLocal()).not.toBeNull());
    cleanup();

    renderForm({ inmueble: EXISTENTE });
    expect(await screen.findByText('Hay cambios sin guardar')).toBeInTheDocument();
    expect(campo('Título (español)')).toHaveValue('Apartamento en Laureles');
    fireEvent.click(screen.getByRole('button', { name: 'Recuperar cambios' }));
    expect(campo('Título (español)')).toHaveValue('Título a medias');
    expect(screen.queryByText('Hay cambios sin guardar')).toBeNull();
  });

  it('«Descartar» borra el borrador y deja lo guardado', async () => {
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Título a medias');
    await waitFor(() => expect(guardadoLocal()).not.toBeNull());
    cleanup();

    renderForm({ inmueble: EXISTENTE });
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(campo('Título (español)')).toHaveValue('Apartamento en Laureles');
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });

  it('avisa si el inmueble se guardó después desde otro lugar', async () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({
        valores: {
          ...(await import('@/lib/admin-inmueble-form')).desdeInmueble(EXISTENTE),
          precio: '1',
        },
        guardadoEn: '2026-12-02T12:00:00.000Z',
        baseUpdatedAt: '2026-12-01T00:00:00.000Z',
      }),
    );
    renderForm({ inmueble: EXISTENTE });
    expect(await screen.findByText(/se guardó después desde otro lugar/)).toBeInTheDocument();
  });
});

describe('InmuebleForm | sin conexión (AC7.5.6)', () => {
  afterEach(() => simularConexion(true));

  it('deshabilita guardar y eliminar, conserva lo escrito y vuelve al recuperar la conexión', () => {
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Escrito sin señal');
    simularConexion(false);

    expect(screen.getByRole('button', { name: 'Guardar sin activar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Eliminar inmueble' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Elegir fotos' })).toBeDisabled();
    expect(campo('Título (español)')).toHaveValue('Escrito sin señal');
    expect(actualizarInmueble).not.toHaveBeenCalled();

    simularConexion(true);
    expect(screen.getByRole('button', { name: 'Guardar sin activar' })).toBeEnabled();
  });

  it('Enter en un campo sin conexión no envía: avisa y conserva lo escrito', async () => {
    renderForm({ inmueble: EXISTENTE });
    simularConexion(false);
    fireEvent.submit(campo('Título (español)').closest('form')!);
    expect(await screen.findByText(/Sin conexión: lo escrito se conserva/)).toBeInTheDocument();
    expect(actualizarInmueble).not.toHaveBeenCalled();
  });
});

describe('InmuebleForm | consultas del panel (US7.4)', () => {
  it('AC7.4.6 | al guardar deja vieja la caché del panel sin volver a pedir el editor abierto', async () => {
    actualizarInmueble.mockResolvedValue({ ...EXISTENTE, updatedAt: '2026-12-03T10:00:00.000Z' });
    const invalidar = vi.spyOn(clienteAdmin(), 'invalidateQueries');
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Apartamento renovado');
    guardar();
    await waitFor(() =>
      expect(invalidar).toHaveBeenCalledWith({ queryKey: ['admin'], refetchType: 'inactive' }),
    );
  });

  it('AC7.4.10 | si guardar tarda demasiado, avisa que puede haberse guardado y conserva lo escrito', async () => {
    actualizarInmueble.mockRejectedValue(
      new ApiError({ code: 'TIMEOUT', message: 'x', status: 0 }),
    );
    renderForm({ inmueble: EXISTENTE });
    escribir('Título (español)', 'Apartamento renovado');
    guardar();
    expect(await screen.findByText(/no sabemos si se guardó/)).toBeInTheDocument();
    expect(campo('Título (español)')).toHaveValue('Apartamento renovado');
  });
});
