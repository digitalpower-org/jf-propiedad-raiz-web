import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PageError from '@/app/[locale]/error';
import GlobalError from '@/app/global-error';

vi.mock('next-intl', () => ({
  useLocale: () => 'es',
  useTranslations: () => (clave: string, valores?: { code?: string }) =>
    valores?.code ? `${clave}:${valores.code}` : clave,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AC5.4.8 | pantalla de error de las páginas', () => {
  it('muestra el aviso con «Reintentar» y un enlace al inicio del idioma', () => {
    render(<PageError error={new Error('fallo')} retry={vi.fn()} />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('title');
    expect(screen.getByRole('button', { name: 'retry' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'home' })).toHaveAttribute('href', '/es');
  });

  it('«Reintentar» llama a retry() para volver a pedir los datos y renderizar', () => {
    const retry = vi.fn();
    render(<PageError error={new Error('fallo')} retry={retry} />);

    fireEvent.click(screen.getByRole('button', { name: 'retry' }));

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('un valor lanzado que no es Error no rompe la pantalla', () => {
    render(<PageError error="texto suelto" retry={vi.fn()} />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/reference/)).not.toBeInTheDocument();
  });

  it('AC5.4.5 / AC5.4.11 | muestra el digest como código de referencia y nunca el mensaje', () => {
    const error = Object.assign(new Error('TypeError: x is undefined'), { digest: 'abc123' });
    render(<PageError error={error} retry={vi.fn()} />);

    expect(screen.getByText('reference:abc123')).toBeInTheDocument();
    expect(screen.queryByText(/TypeError/)).not.toBeInTheDocument();
  });

  it('sin digest no muestra código de referencia', () => {
    render(<PageError error={new Error('fallo')} retry={vi.fn()} />);

    expect(screen.queryByText(/reference/)).not.toBeInTheDocument();
  });
});

describe('AC5.4.8 | fallo del layout raíz', () => {
  it('muestra el aviso en ambos idiomas y «Reintentar» llama a retry()', () => {
    const retry = vi.fn();
    render(<GlobalError error={new Error('fallo')} retry={retry} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Algo salió mal / Something went wrong',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar / Try again' }));

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
