import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { LogoSinMenu } from './LogoSinMenu';

const mockPathname = vi.fn();
vi.mock('next/navigation', () => ({ usePathname: () => mockPathname() }));

afterEach(cleanup);

describe('LogoSinMenu', () => {
  it('no se pinta en el sitio público: el menú ya tiene el logo', () => {
    mockPathname.mockReturnValue('/es/venta');
    render(<LogoSinMenu />);
    expect(screen.queryByAltText('JF Propiedad Raíz')).toBeNull();
  });

  it('se pinta en el panel, donde no hay menú', () => {
    mockPathname.mockReturnValue('/es/admin/inmuebles');
    render(<LogoSinMenu />);
    expect(screen.getByAltText('JF Propiedad Raíz')).toBeTruthy();
  });

  it('con `siempre` se pinta en cualquier ruta (global-error)', () => {
    mockPathname.mockReturnValue('/xyz/abc');
    render(<LogoSinMenu siempre />);
    expect(screen.getByAltText('JF Propiedad Raíz')).toBeTruthy();
  });
});
