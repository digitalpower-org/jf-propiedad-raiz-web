import { describe, expect, it } from 'vitest';
import { CABECERAS_SEGURIDAD, cabecerasDeSeguridad } from './cabeceras-seguridad';

const valor = (clave: string) => CABECERAS_SEGURIDAD.find((c) => c.key === clave)?.value;

describe('cabeceras de seguridad (MT6.2)', () => {
  it('se aplican a todas las rutas', () => {
    expect(cabecerasDeSeguridad()).toEqual([
      { source: '/:path*', headers: [...CABECERAS_SEGURIDAD] },
    ]);
  });

  it('impiden meter el sitio en un iframe', () => {
    expect(valor('X-Frame-Options')).toBe('DENY');
    expect(valor('Content-Security-Policy')).toBe("frame-ancestors 'none'");
  });

  it('desactivan la detección de tipos y limitan el referer', () => {
    expect(valor('X-Content-Type-Options')).toBe('nosniff');
    expect(valor('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });

  it('la CSP completa solo reporta y permite los videos de YouTube', () => {
    const csp = valor('Content-Security-Policy-Report-Only') ?? '';
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain('https://www.youtube-nocookie.com');
    // Fuera de `next dev` no se permite evaluar código.
    expect(csp).not.toContain('unsafe-eval');
  });

  it('HSTS no incluye subdominios (el correo sigue en cPanel)', () => {
    expect(valor('Strict-Transport-Security')).not.toContain('includeSubDomains');
  });
});
