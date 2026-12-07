import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import type { Foto } from '@jf/shared-types';
import { ErrorSubida } from '@/lib/admin-fotos';
import { FotoIntegrante } from './FotoIntegrante';

beforeAll(() => {
  // Mantine consulta matchMedia al montar; jsdom no lo trae.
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
afterEach(cleanup);

const FOTO: Foto = { derivados: [{ clave: 'juan-320.webp', ancho: 320, alto: 320 }] };
const NUEVA: Foto = { derivados: [{ clave: 'nueva-320.webp', ancho: 320, alto: 320 }] };

function renderFoto(props: Partial<React.ComponentProps<typeof FotoIntegrante>> = {}) {
  const onCambio = vi.fn();
  render(
    <MantineProvider>
      <FotoIntegrante nombre="Juan" onCambio={onCambio} {...props} />
    </MantineProvider>,
  );
  return { onCambio };
}

const elegirArchivo = () =>
  fireEvent.change(screen.getByLabelText('Elegir foto de Juan'), {
    target: { files: [new File(['x'], 'juan.jpg', { type: 'image/jpeg' })] },
  });

describe('FotoIntegrante (AC4.5.2)', () => {
  it('sin foto ofrece subir una y la entrega al formulario', async () => {
    const subir = vi.fn().mockResolvedValue(NUEVA);
    const { onCambio } = renderFoto({ subir });
    expect(screen.getByRole('button', { name: 'Subir foto' })).toBeInTheDocument();
    elegirArchivo();
    await waitFor(() => expect(onCambio).toHaveBeenCalledWith(NUEVA));
  });

  it('con foto muestra la miniatura y permite reemplazarla o quitarla', () => {
    const { onCambio } = renderFoto({ foto: FOTO });
    expect(screen.getByRole('img', { name: 'Foto de Juan' }).getAttribute('src')).toMatch(
      /juan-320\.webp$/,
    );
    expect(screen.getByRole('button', { name: 'Reemplazar foto' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto' }));
    expect(onCambio).toHaveBeenCalledWith(undefined);
  });

  it('si falla la confirmación avisa en español y permite reintentar sin volver a subir', async () => {
    const subir = vi
      .fn()
      .mockRejectedValue(new ErrorSubida('No se pudo subir la foto.', 'confirmacion', 'pending/k'));
    const reintentar = vi.fn().mockResolvedValue(NUEVA);
    const { onCambio } = renderFoto({ subir, reintentar });
    elegirArchivo();
    expect(await screen.findByText('No se pudo subir la foto.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(onCambio).toHaveBeenCalledWith(NUEVA));
    expect(reintentar).toHaveBeenCalledWith('pending/k');
    expect(subir).toHaveBeenCalledTimes(1);
  });
});
