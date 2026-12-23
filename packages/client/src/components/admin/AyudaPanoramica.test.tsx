import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { PanoramasEditor } from '@/components/admin/PanoramasEditor';
import { PROMPT_CORRECCION_PANORAMICA, PROMPT_PANORAMICA } from '@/lib/prompt-panoramica';

const writeText = vi.fn<(texto: string) => Promise<void>>();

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
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'clipboard');
});

const abrir = async () => {
  render(
    <MantineProvider>
      <PanoramasEditor panoramas={[]} onChange={vi.fn()} />
    </MantineProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Crear una con Gemini' }));
  return screen.findByRole('dialog', { name: 'Crear una panorámica con Gemini' });
};

describe('PanoramasEditor | ayuda para crear la panorámica con Gemini (AC4.3.7)', () => {
  it('«Copiar prompt» copia el prompt completo y lo confirma', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar prompt' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Prompt copiado');
    expect(writeText).toHaveBeenCalledExactlyOnceWith(PROMPT_PANORAMICA);
  });

  it('«Copiar corrección» copia el prompt corto', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar corrección' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Corrección copiada');
    expect(writeText).toHaveBeenCalledExactlyOnceWith(PROMPT_CORRECCION_PANORAMICA);
  });

  it('si el navegador no deja copiar, muestra el texto para copiarlo a mano', async () => {
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar prompt' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo copiar');
    expect(screen.getByRole('textbox', { name: 'Texto para copiar' })).toHaveValue(
      PROMPT_PANORAMICA,
    );
  });

  it('Gemini se abre en otra pestaña, para no perder lo escrito en el formulario', async () => {
    await abrir();
    const enlace = screen.getByRole('link', { name: /Abrir Gemini/ });
    expect(enlace).toHaveAttribute('href', 'https://gemini.google.com/app');
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('pide comparar el resultado con las fotos antes de publicarlo', async () => {
    expect(await abrir()).toHaveTextContent(/no la publique/i);
  });
});

describe('prompt de la panorámica', () => {
  it('exige 2:1, unión de bordes y no inventar ni quitar nada', () => {
    expect(PROMPT_PANORAMICA).toMatch(/2:1/);
    expect(PROMPT_PANORAMICA).toMatch(/borde izquierdo y el derecho/);
    expect(PROMPT_PANORAMICA).toMatch(/NO agregues nada/);
    expect(PROMPT_PANORAMICA).toMatch(/NO quites nada/);
  });
});
