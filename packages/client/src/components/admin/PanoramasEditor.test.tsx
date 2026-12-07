import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { useState } from 'react';
import type { Panorama } from '@jf/shared-types';
import { PanoramasEditor } from '@/components/admin/PanoramasEditor';
import { ErrorSubida } from '@/lib/admin-fotos';
import type { Entorno } from '@/lib/datos-moviles';

// Conexión simulada para el aviso de datos móviles; por defecto, el computador (sin aviso).
const red = vi.hoisted(() => ({ entorno: { pantallaTactil: false } as Entorno }));
vi.mock('@/lib/datos-moviles', async (original) => ({
  ...(await original<typeof import('@/lib/datos-moviles')>()),
  entornoDelNavegador: () => red.entorno,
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
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  red.entorno = { pantallaTactil: false };
});

const panorama = (id: string): Panorama => ({
  derivados: [
    { clave: `${id}-320.webp`, ancho: 320, alto: 160 },
    { clave: `${id}-640.webp`, ancho: 640, alto: 320 },
  ],
});

/** Envoltorio con estado real, como lo usa el formulario. */
function Probar({
  inicial = [],
  subir,
  reintentar,
}: {
  inicial?: Panorama[];
  subir: React.ComponentProps<typeof PanoramasEditor>['subir'];
  reintentar?: React.ComponentProps<typeof PanoramasEditor>['reintentar'];
}) {
  const [panoramas, setPanoramas] = useState<Panorama[]>(inicial);
  return (
    <MantineProvider>
      <PanoramasEditor
        panoramas={panoramas}
        onChange={setPanoramas}
        subir={subir}
        {...(reintentar ? { reintentar } : {})}
      />
      <output data-testid="lista">
        {panoramas.map((p) => p.derivados[0]!.clave.split('-')[0]).join(',')}
      </output>
    </MantineProvider>
  );
}

const lista = () => screen.getByTestId('lista').textContent;
const input = () => screen.getByLabelText('Elegir panorámicas');
const elegir = (...nombres: string[]) =>
  fireEvent.change(input(), {
    target: { files: nombres.map((n) => new File(['x'], n, { type: 'image/jpeg' })) },
  });
const subirBoton = () => screen.getByRole('button', { name: 'Subir panorámica' });

describe('PanoramasEditor | lista (AC4.3.3)', () => {
  it('muestra cada panorámica 2:1 con su miniatura de 640 del dominio de medios', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://media.test');
    render(<Probar inicial={[panorama('a')]} subir={vi.fn()} />);
    const tarjeta = screen.getByTestId('panorama');
    expect(within(tarjeta).getByRole('img', { name: 'Panorámica 1' })).toHaveAttribute(
      'src',
      'https://media.test/derivados/panorama/a-640.webp',
    );
  });

  it('solo acepta JPG', () => {
    render(<Probar subir={vi.fn()} />);
    expect(input()).toHaveAttribute('accept', 'image/jpeg');
  });

  it('quitar pide confirmación; «No» la conserva', () => {
    render(<Probar inicial={[panorama('a'), panorama('b')]} subir={vi.fn()} />);
    const primera = () => screen.getAllByTestId('panorama')[0]!;
    fireEvent.click(within(primera()).getByRole('button', { name: 'Quitar' }));
    fireEvent.click(within(primera()).getByRole('button', { name: 'No' }));
    expect(lista()).toBe('a,b');
    fireEvent.click(within(primera()).getByRole('button', { name: 'Quitar' }));
    expect(within(primera()).getByText('¿Quitar esta panorámica?')).toBeInTheDocument();
    fireEvent.click(within(primera()).getByRole('button', { name: 'Sí, quitar' }));
    expect(lista()).toBe('b');
  });
});

describe('PanoramasEditor | máximo de tres (AC4.3.4)', () => {
  it('con tres, el botón y el campo de archivo quedan deshabilitados y lo explica', () => {
    render(<Probar inicial={[panorama('a'), panorama('b'), panorama('c')]} subir={vi.fn()} />);
    expect(subirBoton()).toBeDisabled();
    expect(input()).toBeDisabled();
    expect(screen.getByText(/Ya tiene 3 panorámicas, el máximo/)).toBeInTheDocument();
  });

  it('al quitar una, se puede volver a subir', () => {
    render(<Probar inicial={[panorama('a'), panorama('b'), panorama('c')]} subir={vi.fn()} />);
    const ultima = screen.getAllByTestId('panorama')[2]!;
    fireEvent.click(within(ultima).getByRole('button', { name: 'Quitar' }));
    fireEvent.click(within(ultima).getByRole('button', { name: 'Sí, quitar' }));
    expect(subirBoton()).toBeEnabled();
  });

  it('si se eligen más de las que caben, solo sube las que caben', async () => {
    const subir = vi.fn(async (archivo: File) => panorama(archivo.name.replace('.jpg', '')));
    render(<Probar inicial={[panorama('a')]} subir={subir} />);
    elegir('n1.jpg', 'n2.jpg', 'n3.jpg');
    await waitFor(() => expect(lista()).toBe('a,n1,n2'));
    expect(subir).toHaveBeenCalledTimes(2);
    expect(subirBoton()).toBeDisabled();
  });

  it('las que están subiendo ya ocupan cupo', async () => {
    let terminar: (p: Panorama) => void = () => {};
    const subir = vi.fn(
      (_archivo: File, onProgreso: (p: number) => void) =>
        new Promise<Panorama>((resolve) => {
          onProgreso(30);
          terminar = resolve;
        }),
    );
    render(<Probar inicial={[panorama('a'), panorama('b')]} subir={subir} />);
    elegir('n1.jpg');
    const barra = await screen.findByRole('progressbar', { name: /n1\.jpg/ });
    expect(barra).toHaveAttribute('aria-valuenow', '30');
    expect(subirBoton()).toBeDisabled();
    await act(async () => terminar(panorama('n1')));
    expect(lista()).toBe('a,b,n1');
  });
});

describe('PanoramasEditor | errores (AC4.3.5)', () => {
  it('una imagen que no es 2:1 muestra el error en español y libera el cupo', async () => {
    const subir = vi.fn(async () => {
      throw new ErrorSubida(
        'La panorámica debe tener proporción 2:1: el ancho, el doble del alto.',
        'subida',
      );
    });
    render(<Probar inicial={[panorama('a'), panorama('b')]} subir={subir} />);
    elegir('cuadrada.jpg');
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('cuadrada.jpg: La panorámica debe tener proporción 2:1');
    expect(subirBoton()).toBeEnabled();
    fireEvent.click(within(alerta).getByRole('button', { name: 'Descartar' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('si falló la confirmación, «Reintentar» confirma la misma clave sin volver a subir', async () => {
    const subir = vi.fn(async () => {
      throw new ErrorSubida(
        'No se pudo subir la panorámica. Intente de nuevo.',
        'confirmacion',
        'pending/k.jpg',
      );
    });
    const reintentar = vi.fn(async () => panorama('k'));
    render(<Probar subir={subir} reintentar={reintentar} />);
    elegir('k.jpg');
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(lista()).toBe('k'));
    expect(reintentar).toHaveBeenCalledWith('pending/k.jpg');
    expect(subir).toHaveBeenCalledTimes(1);
  });

  it('un error inesperado muestra un mensaje genérico y «Reintentar» vuelve a subir', async () => {
    const subir = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(panorama('ok'));
    render(<Probar subir={subir} />);
    elegir('ok.jpg');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo subir la panorámica. Intente de nuevo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(lista()).toBe('ok'));
    expect(subir).toHaveBeenCalledTimes(2);
  });
});

describe('PanoramasEditor | aviso de datos móviles (US7.5)', () => {
  it('3 panorámicas desde el celular con datos preguntan; «Subir solo 2» sube las dos primeras', async () => {
    red.entorno = { conexion: { type: 'cellular' }, pantallaTactil: true };
    const subir = vi.fn(async (archivo: File) => panorama(archivo.name.replace('.jpg', '')));
    render(<Probar subir={subir} />);
    elegir('a.jpg', 'b.jpg', 'c.jpg');

    expect(await screen.findByRole('dialog')).toHaveTextContent('Eligió 3 panorámicas');
    expect(subir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Subir solo 2' }));
    await waitFor(() => expect(lista()).toBe('a,b'));
  });
});
