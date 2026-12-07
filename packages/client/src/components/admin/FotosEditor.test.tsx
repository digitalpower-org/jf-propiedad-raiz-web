import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { useState } from 'react';
import type { Foto } from '@jf/shared-types';
import { FotosEditor } from '@/components/admin/FotosEditor';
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

const foto = (id: string): Foto => ({
  derivados: [
    { clave: `${id}-320.webp`, ancho: 320 },
    { clave: `${id}-640.webp`, ancho: 640 },
  ],
});

/** Envoltorio con estado real, como lo usa el formulario. */
function Probar({
  inicial = [],
  subir,
  reintentar,
}: {
  inicial?: Foto[];
  subir: React.ComponentProps<typeof FotosEditor>['subir'];
  reintentar?: React.ComponentProps<typeof FotosEditor>['reintentar'];
}) {
  const [fotos, setFotos] = useState<Foto[]>(inicial);
  return (
    <MantineProvider>
      <FotosEditor
        fotos={fotos}
        onChange={setFotos}
        subir={subir}
        {...(reintentar ? { reintentar } : {})}
      />
      <output data-testid="orden">
        {fotos.map((f) => f.derivados[0]!.clave.split('-')[0]).join(',')}
      </output>
    </MantineProvider>
  );
}

const orden = () => screen.getByTestId('orden').textContent;
const elegirArchivos = (...nombres: string[]) =>
  fireEvent.change(screen.getByLabelText('Elegir fotos'), {
    target: { files: nombres.map((n) => new File(['x'], n, { type: 'image/jpeg' })) },
  });
const tarjeta = (n: number) => screen.getAllByTestId('foto')[n]!;

describe('FotosEditor | grilla y portada (AC4.2.2, AC4.2.3, AC4.2.5)', () => {
  it('la primera foto lleva la insignia «Portada» y las imágenes salen del dominio de medios', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://media.test');
    render(<Probar inicial={[foto('a'), foto('b')]} subir={vi.fn()} />);
    expect(within(tarjeta(0)).getByText('Portada')).toBeInTheDocument();
    expect(within(tarjeta(1)).queryByText('Portada')).toBeNull();
    expect(within(tarjeta(0)).getByRole('img')).toHaveAttribute(
      'src',
      'https://media.test/derivados/foto/a-640.webp',
    );
  });

  it('«Establecer como portada» y mover antes/después cambian el orden', () => {
    render(<Probar inicial={[foto('a'), foto('b'), foto('c')]} subir={vi.fn()} />);
    fireEvent.click(within(tarjeta(2)).getByRole('button', { name: /Establecer como portada/ }));
    expect(orden()).toBe('c,a,b');
    fireEvent.click(within(tarjeta(1)).getByRole('button', { name: 'Mover después' }));
    expect(orden()).toBe('c,b,a');
    fireEvent.click(within(tarjeta(1)).getByRole('button', { name: 'Mover antes' }));
    expect(orden()).toBe('b,c,a');
  });

  it('la portada no ofrece «Mover antes» ni la última «Mover después»', () => {
    render(<Probar inicial={[foto('a'), foto('b')]} subir={vi.fn()} />);
    expect(within(tarjeta(0)).getByRole('button', { name: 'Mover antes' })).toBeDisabled();
    expect(within(tarjeta(1)).getByRole('button', { name: 'Mover después' })).toBeDisabled();
  });

  it('eliminar pide confirmación y la siguiente pasa a portada (AC4.2.7)', () => {
    render(<Probar inicial={[foto('a'), foto('b')]} subir={vi.fn()} />);
    fireEvent.click(within(tarjeta(0)).getByRole('button', { name: 'Eliminar' }));
    expect(orden()).toBe('a,b');
    fireEvent.click(within(tarjeta(0)).getByRole('button', { name: 'Sí, eliminar' }));
    expect(orden()).toBe('b');
    expect(within(tarjeta(0)).getByText('Portada')).toBeInTheDocument();
  });
});

describe('FotosEditor | subida (AC4.2.1, AC4.2.4, AC4.2.6)', () => {
  it('sube varios archivos y los añade al final, sin reemplazar la portada', async () => {
    const subir = vi.fn(async (archivo: File, onProgreso: (p: number) => void) => {
      onProgreso(50);
      return foto(archivo.name.replace('.jpg', ''));
    });
    render(<Probar inicial={[foto('a')]} subir={subir} />);
    elegirArchivos('n1.jpg', 'n2.jpg');
    await waitFor(() => expect(orden()).toBe('a,n1,n2'));
    expect(subir).toHaveBeenCalledTimes(2);
  });

  it('AC7.5.3 | sube 2 a la vez y las agrega en el orden en que se eligieron', async () => {
    const terminar = new Map<string, () => void>();
    let activas = 0;
    let maximo = 0;
    const subir = vi.fn(
      (archivo: File) =>
        new Promise<Foto>((resolve) => {
          activas++;
          maximo = Math.max(maximo, activas);
          terminar.set(archivo.name, () => {
            activas--;
            resolve(foto(archivo.name.replace('.jpg', '')));
          });
        }),
    );
    render(<Probar subir={subir} />);
    elegirArchivos('n1.jpg', 'n2.jpg', 'n3.jpg');
    await waitFor(() => expect(subir).toHaveBeenCalledTimes(2));

    // Termina primero la segunda: espera a la primera para no desordenar.
    await act(async () => terminar.get('n2.jpg')!());
    expect(orden()).toBe('');
    await waitFor(() => expect(subir).toHaveBeenCalledTimes(3));
    await act(async () => terminar.get('n1.jpg')!());
    expect(orden()).toBe('n1,n2');
    await act(async () => terminar.get('n3.jpg')!());
    expect(orden()).toBe('n1,n2,n3');
    expect(maximo).toBe(2);
  });

  it('muestra el progreso mientras sube', async () => {
    let terminar: (f: Foto) => void = () => {};
    const subir = vi.fn(
      (_archivo: File, onProgreso: (p: number) => void) =>
        new Promise<Foto>((resolve) => {
          onProgreso(40);
          terminar = resolve;
        }),
    );
    render(<Probar subir={subir} />);
    elegirArchivos('casa.jpg');
    const barra = await screen.findByRole('progressbar', { name: /casa\.jpg/ });
    expect(barra).toHaveAttribute('aria-valuenow', '40');
    await act(async () => terminar(foto('casa')));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(orden()).toBe('casa');
  });

  it('si un archivo falla, muestra su error en español sin afectar a los demás', async () => {
    const subir = vi.fn(async (archivo: File) => {
      if (archivo.name === 'mala.jpg') {
        throw new ErrorSubida(
          'La foto es muy pequeña: su lado mayor debe medir al menos 800 px.',
          'confirmacion',
          'pending/k.jpg',
        );
      }
      return foto('buena');
    });
    render(<Probar subir={subir} />);
    elegirArchivos('mala.jpg', 'buena.jpg');
    expect(await screen.findByRole('alert')).toHaveTextContent(/mala\.jpg.*800 px/);
    await waitFor(() => expect(orden()).toBe('buena'));
  });

  it('«Reintentar» tras una confirmación fallida reutiliza la clave sin volver a subir', async () => {
    const subir = vi.fn(async () => {
      throw new ErrorSubida(
        'No se pudo subir la foto. Intente de nuevo.',
        'confirmacion',
        'pending/k.jpg',
      );
    });
    const reintentar = vi.fn(async () => foto('ok'));
    render(<Probar subir={subir} reintentar={reintentar} />);
    elegirArchivos('casa.jpg');
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(orden()).toBe('ok'));
    expect(reintentar).toHaveBeenCalledWith('pending/k.jpg');
    expect(subir).toHaveBeenCalledTimes(1);
  });

  it('«Reintentar» tras una subida fallida vuelve a subir el archivo', async () => {
    const subir = vi
      .fn()
      .mockRejectedValueOnce(
        new ErrorSubida('No se pudo subir la foto. Intente de nuevo.', 'subida'),
      )
      .mockResolvedValueOnce(foto('ok'));
    render(<Probar subir={subir} />);
    elegirArchivos('casa.jpg');
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(orden()).toBe('ok'));
    expect(subir).toHaveBeenCalledTimes(2);
  });
});

describe('FotosEditor | aviso de datos móviles (US7.5)', () => {
  const subirOk = () => vi.fn(async (archivo: File) => foto(archivo.name.replace('.jpg', '')));

  it('en el celular con datos, más de 2 fotos pregunta antes de subir', async () => {
    red.entorno = { conexion: { type: 'cellular' }, pantallaTactil: true };
    const subir = subirOk();
    render(<Probar subir={subir} />);
    elegirArchivos('a.jpg', 'b.jpg', 'c.jpg');

    expect(
      await screen.findByRole('dialog', { name: '¿Está usando datos móviles?' }),
    ).toHaveTextContent('Eligió 3 fotos');
    expect(subir).not.toHaveBeenCalled();
  });

  it('«Subir solo 2» sube las dos primeras', async () => {
    red.entorno = { conexion: { type: 'cellular' }, pantallaTactil: true };
    const subir = subirOk();
    render(<Probar subir={subir} />);
    elegirArchivos('a.jpg', 'b.jpg', 'c.jpg');
    fireEvent.click(await screen.findByRole('button', { name: 'Subir solo 2' }));

    await waitFor(() => expect(orden()).toBe('a,b'));
    expect(subir).toHaveBeenCalledTimes(2);
  });

  it('«Estoy en wifi» sube todas y no vuelve a preguntar en el editor', async () => {
    red.entorno = { pantallaTactil: true };
    const subir = subirOk();
    render(<Probar subir={subir} />);
    elegirArchivos('a.jpg', 'b.jpg', 'c.jpg');
    fireEvent.click(await screen.findByRole('button', { name: 'Estoy en wifi: subir las 3' }));
    await waitFor(() => expect(orden()).toBe('a,b,c'));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    elegirArchivos('d.jpg', 'e.jpg', 'f.jpg');
    await waitFor(() => expect(orden()).toBe('a,b,c,d,e,f'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cerrar el aviso no sube nada', async () => {
    red.entorno = { conexion: { type: 'cellular' }, pantallaTactil: true };
    const subir = subirOk();
    render(<Probar subir={subir} />);
    elegirArchivos('a.jpg', 'b.jpg', 'c.jpg');
    const dialogo = await screen.findByRole('dialog');
    fireEvent.keyDown(dialogo, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(subir).not.toHaveBeenCalled();
  });

  it.each([
    ['con 2 fotos', { conexion: { type: 'cellular' }, pantallaTactil: true }, ['a.jpg', 'b.jpg']],
    [
      'con wifi informado',
      { conexion: { type: 'wifi' }, pantallaTactil: true },
      ['a.jpg', 'b.jpg', 'c.jpg'],
    ],
  ] as const)('%s sube sin preguntar', async (_caso, entorno, archivos) => {
    red.entorno = entorno;
    const subir = subirOk();
    render(<Probar subir={subir} />);
    elegirArchivos(...archivos);

    await waitFor(() => expect(subir).toHaveBeenCalledTimes(archivos.length));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
