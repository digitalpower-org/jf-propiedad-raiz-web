import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropertyListParams } from '@/lib/api-catalog';
import type { ApiResponse } from '@/lib/http-client';
import type { IHttpClient } from '@/lib/http-client.types';
import { ApiError } from '@/lib/api-error';
import { PropertyGrid } from './PropertyGrid';

// Si la API falla, el visitante debe ver «No pudimos cargar…» con «Reintentar», nunca el estado
// vacío («No encontramos propiedades»), que le haría creer que no hay inmuebles.

vi.mock('next-intl', () => ({ useTranslations: () => (clave: string) => clave }));
vi.mock('react-intersection-observer', () => ({
  useInView: () => ({ ref: () => undefined, inView: false }),
}));
vi.mock('./PropertyCard', () => ({
  PropertyCardComponent: ({ property }: { property: { id: string } }) => (
    <article data-testid={`card-${property.id}`} />
  ),
}));
vi.mock('@/lib/whatsapp', () => ({
  getWhatsAppNumber: () => null,
  buildWhatsAppUrl: () => '',
}));

type Respuesta = 'ok' | 'vacio' | 'falla';

/** API falsa: decide por consulta (destacada sí/no y si hay filtro de tipo). */
function api(decidir: (destacada: boolean, tipo: string | null) => Respuesta): IHttpClient {
  return {
    get: async <T,>(url: string) => {
      const q = new URL(url, 'http://prueba.local').searchParams;
      const destacada = q.get('destacada') === 'true';
      const r = decidir(destacada, q.get('tipo'));
      if (r === 'falla') {
        throw new ApiError({ code: 'VALIDATION_ERROR', message: 'x', status: 422 });
      }
      const items = r === 'ok' ? [{ id: destacada ? 'f1' : 'n1' }] : [];
      return { success: true, data: { items, nextCursor: null } } as unknown as ApiResponse<T>;
    },
  };
}

function crearGrid(cliente: IHttpClient, filtros: Partial<PropertyListParams> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const interfaz = (f: Partial<PropertyListParams>) => (
    <QueryClientProvider client={qc}>
      <PropertyGrid operacion="VENTA" locale="es" filters={f} httpClient={cliente} />
    </QueryClientProvider>
  );
  const { rerender } = render(interfaz(filtros));
  return { filtrarPor: (f: Partial<PropertyListParams>) => rerender(interfaz(f)) };
}

afterEach(cleanup);

describe('PropertyGrid | la API falla', () => {
  it('control: si la API responde sin inmuebles, muestra el estado vacío', async () => {
    crearGrid(api(() => 'vacio'));
    expect(await screen.findByText('emptyTitle')).toBeInTheDocument();
    expect(screen.queryByText('loadError')).toBeNull();
  });

  it('si falla todo desde el inicio, muestra el error con «Reintentar»', async () => {
    crearGrid(api(() => 'falla'));
    expect(await screen.findByText('loadError')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'retry' })).toBeInTheDocument();
    expect(screen.queryByText('emptyTitle')).toBeNull();
  });

  it('si fallan las destacadas y las demás vienen vacías, no dice «sin resultados»', async () => {
    crearGrid(api((destacada) => (destacada ? 'falla' : 'vacio')));
    expect(await screen.findByText('loadError')).toBeInTheDocument();
    expect(screen.queryByText('emptyTitle')).toBeNull();
  });

  it('si al cambiar de filtro la API falla, muestra el error y no el vacío', async () => {
    const { filtrarPor } = crearGrid(api((_d, tipo) => (tipo ? 'falla' : 'ok')));
    await screen.findByTestId('card-n1');
    filtrarPor({ tipo: 'CASA' });
    expect(await screen.findByText('loadError')).toBeInTheDocument();
    expect(screen.queryByText('emptyTitle')).toBeNull();
  });

  it('«Reintentar» vuelve a pedir y muestra los inmuebles si la API se recupera', async () => {
    let caida = true;
    crearGrid(api(() => (caida ? 'falla' : 'ok')));
    await screen.findByText('loadError');
    caida = false;
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));
    expect(await screen.findByTestId('card-n1')).toBeInTheDocument();
    expect(screen.queryByText('loadError')).toBeNull();
  });
});
