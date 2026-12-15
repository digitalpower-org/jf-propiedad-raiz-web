import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activarInmueble,
  actualizarInmueble,
  crearInmueble,
  diasRestantes,
  eliminarInmueble,
  listarInmueblesAdmin,
  obtenerInmuebleAdmin,
  ocultarInmueble,
  restaurarInmueble,
} from './admin-propiedades';
import { ApiError } from './api-error';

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
  it('lista los inmuebles del endpoint de admin en páginas de 50', async () => {
    httpClient.mockResolvedValue({ success: true, data: { items: [ITEM], nextCursor: null } });
    await expect(listarInmueblesAdmin()).resolves.toEqual([ITEM]);
    expect(httpClient).toHaveBeenCalledTimes(1);
    expect(httpClient).toHaveBeenCalledWith('/api/admin/properties?limit=50');
  });

  it('sigue nextCursor hasta traerlos todos', async () => {
    const OTRO = { ...ITEM, id: 'p2', codigo: 'JF-0002' };
    httpClient
      .mockResolvedValueOnce({ success: true, data: { items: [ITEM], nextCursor: 'c 1' } })
      .mockResolvedValueOnce({ success: true, data: { items: [OTRO] } });
    await expect(listarInmueblesAdmin()).resolves.toEqual([ITEM, OTRO]);
    expect(httpClient).toHaveBeenNthCalledWith(2, '/api/admin/properties?limit=50&cursor=c+1');
  });

  it('no se queda en un ciclo si el cursor se repite', async () => {
    httpClient.mockResolvedValue({ success: true, data: { items: [ITEM], nextCursor: 'igual' } });
    await expect(listarInmueblesAdmin()).resolves.toHaveLength(2);
    expect(httpClient).toHaveBeenCalledTimes(2);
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

describe('papelera (AC1.7.10, AC1.7.11)', () => {
  it('pide la papelera con status=deleted', async () => {
    httpClient.mockResolvedValue({ success: true, data: { items: [], nextCursor: null } });
    await listarInmueblesAdmin('deleted');
    expect(httpClient).toHaveBeenCalledWith('/api/admin/properties?limit=50&status=deleted');
  });

  it('restaura con POST al BFF', async () => {
    httpClient.mockResolvedValue({ success: true, data: {} });
    await restaurarInmueble('p 1');
    expect(httpClient).toHaveBeenCalledWith('/api/properties/p%201/restore', { method: 'POST' });
  });

  it('propaga el 409 del backend con su mensaje', async () => {
    const conflicto = new ApiError({ code: 'CONFLICT', message: 'En transición', status: 409 });
    httpClient.mockRejectedValue(conflicto);
    await expect(restaurarInmueble('p1')).rejects.toBe(conflicto);
  });

  it('días restantes: redondea hacia arriba, 0 si venció y null sin fecha válida', () => {
    const ahora = Date.parse('2026-12-15T12:00:00.000Z');
    expect(diasRestantes('2026-12-16T11:00:00.000Z', ahora)).toBe(1);
    expect(diasRestantes('2027-01-14T12:00:00.000Z', ahora)).toBe(30);
    expect(diasRestantes('2026-12-10T00:00:00.000Z', ahora)).toBe(0);
    expect(diasRestantes(undefined, ahora)).toBeNull();
    expect(diasRestantes(null, ahora)).toBeNull();
    expect(diasRestantes('no es fecha', ahora)).toBeNull();
  });
});

describe('editor: leer, crear y actualizar (AC4.1.2, AC4.1.8)', () => {
  it('un inmueble eliminado (DELETED) se trata como no encontrado', async () => {
    httpClient.mockResolvedValue({ success: true, data: { id: 'p1', status: 'DELETED' } });
    await expect(obtenerInmuebleAdmin('p1')).rejects.toMatchObject({ status: 404 });
  });

  it('lee un inmueble por id incluyendo los ocultos', async () => {
    httpClient.mockResolvedValue({ success: true, data: { id: 'p1', codigo: 'JF-0001' } });
    await expect(obtenerInmuebleAdmin('p1')).resolves.toMatchObject({ codigo: 'JF-0001' });
    expect(httpClient).toHaveBeenCalledWith('/api/admin/properties/p1');
  });

  it('crea con POST y devuelve el inmueble creado', async () => {
    httpClient.mockResolvedValue({ success: true, data: { id: 'nuevo', codigo: 'JF-0099' } });
    const creado = await crearInmueble({ operacion: 'VENTA' });
    expect(creado).toMatchObject({ id: 'nuevo' });
    expect(httpClient).toHaveBeenCalledWith('/api/properties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operacion: 'VENTA' }),
    });
  });

  it('actualiza con PUT enviando updatedAt para detectar conflictos', async () => {
    httpClient.mockResolvedValue({ success: true, data: { id: 'p1' } });
    await actualizarInmueble('p1', { precio: 5 }, '2026-12-02T10:00:00.000Z');
    expect(httpClient).toHaveBeenCalledWith('/api/properties/p1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ precio: 5, updatedAt: '2026-12-02T10:00:00.000Z' }),
    });
  });
});

describe('eliminarInmueble (AC4.1.7)', () => {
  it('hace DELETE (soft delete) del inmueble', async () => {
    httpClient.mockResolvedValue({ success: true, data: { id: 'p1', status: 'DELETED' } });
    await eliminarInmueble('p1');
    expect(httpClient).toHaveBeenCalledWith('/api/properties/p1', { method: 'DELETE' });
  });
});
