import { beforeEach, describe, expect, it, vi } from 'vitest';
import { activarInmueble, listarInmueblesAdmin, ocultarInmueble } from './admin-propiedades';

const { httpClient } = vi.hoisted(() => ({ httpClient: vi.fn() }));
vi.mock('./http-client', () => ({ httpClient }));

const ITEM = {
  id: 'p1',
  codigo: 'JF-0001',
  slug: 'casa-envigado',
  titulo: { es: 'Casa en Envigado' },
  operacion: 'VENTA',
  status: 'ACTIVE',
  destacada: false,
  updatedAt: '2026-12-01T10:00:00.000Z',
};

beforeEach(() => {
  httpClient.mockReset();
});

describe('admin-propiedades (AC4.1.1)', () => {
  it('lista los inmuebles del endpoint de admin en una sola llamada', async () => {
    httpClient.mockResolvedValue({ success: true, data: { items: [ITEM] } });
    await expect(listarInmueblesAdmin()).resolves.toEqual([ITEM]);
    expect(httpClient).toHaveBeenCalledTimes(1);
    expect(httpClient).toHaveBeenCalledWith('/api/admin/properties');
  });

  it('oculta con POST a /hide', async () => {
    httpClient.mockResolvedValue({ success: true, data: {} });
    await ocultarInmueble('p1');
    expect(httpClient).toHaveBeenCalledWith('/api/properties/p1/hide', { method: 'POST' });
  });

  it('activa con POST a /activate', async () => {
    httpClient.mockResolvedValue({ success: true, data: {} });
    await activarInmueble('p1');
    expect(httpClient).toHaveBeenCalledWith('/api/properties/p1/activate', { method: 'POST' });
  });

  it('codifica el identificador en la URL', async () => {
    httpClient.mockResolvedValue({ success: true, data: {} });
    await ocultarInmueble('a/b c');
    expect(httpClient).toHaveBeenCalledWith('/api/properties/a%2Fb%20c/hide', { method: 'POST' });
  });

  it('propaga el error del cliente HTTP', async () => {
    httpClient.mockRejectedValue(new Error('x'));
    await expect(listarInmueblesAdmin()).rejects.toThrow('x');
  });
});
