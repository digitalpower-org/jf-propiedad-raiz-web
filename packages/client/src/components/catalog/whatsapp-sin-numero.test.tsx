import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { PropertyCardComponent } from './PropertyCard';
import { PropertyStickySidebar } from './PropertyStickySidebar';

vi.unmock('@/lib/whatsapp');

const propiedad = {
  id: 'p1',
  codigo: 'JF-0001',
  slug: 'casa-JF-0001',
  operacion: 'VENTA',
  tipo: 'CASA',
  titulo: { es: 'Casa' },
  precio: 1000,
  departamento: 'Antioquia',
  municipio: 'Rionegro',
  destacada: false,
  createdAt: '2026-01-01T00:00:00.000Z',
} as never;

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe.each([
  ['tarjeta', () => <PropertyCardComponent property={propiedad} locale="es" />],
  ['ficha', () => <PropertyStickySidebar property={propiedad} locale="es" />],
])('WhatsApp en la %s', (_nombre, pintar) => {
  const enlace = () => document.querySelector('a[href*="wa.me"]');

  it('sin número configurado no muestra el botón', () => {
    vi.stubEnv('NEXT_PUBLIC_WHATSAPP_NUMBER', '');
    render(pintar());
    expect(enlace()).toBeNull();
  });

  it('con número lo normaliza a solo dígitos', () => {
    vi.stubEnv('NEXT_PUBLIC_WHATSAPP_NUMBER', '+57 302 467 9380');
    render(pintar());
    expect(enlace()?.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/573024679380\?text=/);
  });
});
