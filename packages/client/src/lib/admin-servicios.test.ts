import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Service } from '@jf/shared-types';
import {
  aCuerpoServicio,
  activarServicio,
  actualizarServicio,
  crearServicio,
  desdeServicio,
  eliminarServicio,
  estadoTraduccion,
  formularioServicioVacio,
  listarServiciosAdmin,
  moverServicio,
  obtenerServicioAdmin,
  ocultarServicio,
  ordenAlFinal,
  reordenarServicios,
  traduccionesPendientesServicio,
  validarServicio,
} from './admin-servicios';
import { ApiError } from './api-error';

const { httpClient } = vi.hoisted(() => ({ httpClient: vi.fn() }));
vi.mock('./http-client', () => ({ httpClient }));

const FOTO = { derivados: [{ clave: 'obra-640.webp', ancho: 640, alto: 480 }] };

const SERVICIO = {
  id: 's1',
  slug: 'diseno-arquitectonico',
  status: 'HIDDEN',
  titulo: { es: 'Diseño arquitectónico', en: 'Architectural design' },
  resumen: { es: 'Planos y licencias', en: 'Plans and permits' },
  cuerpo: { es: 'Primer párrafo.\n\nSegundo párrafo.', en: 'First.\n\nSecond.' },
  fotos: [FOTO],
  orden: 2,
  updatedAt: '2026-12-05T10:00:00.000Z',
} as unknown as Service;

const tarjeta = (id: string, status?: string) => ({
  id,
  slug: id,
  titulo: { es: `Servicio ${id}` },
  resumen: { es: 'R' },
  orden: 0,
  ...(status ? { status } : {}),
});

beforeEach(() => {
  httpClient.mockReset();
});

describe('listarServiciosAdmin (US4.4)', () => {
  it('pide activos y ocultos por la ruta de admin, en páginas de 50, con su estado', async () => {
    httpClient.mockResolvedValue({
      success: true,
      data: { items: [tarjeta('a', 'ACTIVE'), tarjeta('b', 'HIDDEN')], nextCursor: null },
    });
    const lista = await listarServiciosAdmin();
    expect(httpClient).toHaveBeenCalledWith('/api/admin/services?includeHidden=true&limit=50');
    expect(lista.map((s) => [s.id, s.status])).toEqual([
      ['a', 'ACTIVE'],
      ['b', 'HIDDEN'],
    ]);
  });

  it('sin estado en la respuesta lo trata como oculto: nunca lo anuncia como público', async () => {
    httpClient.mockResolvedValue({ success: true, data: { items: [tarjeta('a')] } });
    expect((await listarServiciosAdmin())[0]?.status).toBe('HIDDEN');
  });

  it('sigue nextCursor y corta si el cursor se repite', async () => {
    httpClient
      .mockResolvedValueOnce({ success: true, data: { items: [tarjeta('a')], nextCursor: 'c1' } })
      .mockResolvedValueOnce({ success: true, data: { items: [tarjeta('b')], nextCursor: 'c1' } });
    const lista = await listarServiciosAdmin();
    expect(lista.map((s) => s.id)).toEqual(['a', 'b']);
    expect(httpClient).toHaveBeenCalledTimes(2);
    expect(httpClient).toHaveBeenLastCalledWith(
      '/api/admin/services?includeHidden=true&limit=50&cursor=c1',
    );
  });

  it('una respuesta sin éxito termina la lista', async () => {
    httpClient.mockResolvedValue({ success: false });
    await expect(listarServiciosAdmin()).resolves.toEqual([]);
  });
});

describe('lectura y escritura (US4.4)', () => {
  it('obtiene el servicio para el editor con includeHidden', async () => {
    httpClient.mockResolvedValue({ success: true, data: SERVICIO });
    await expect(obtenerServicioAdmin('s 1')).resolves.toBe(SERVICIO);
    expect(httpClient).toHaveBeenCalledWith('/api/admin/services/s%201?includeHidden=true');
  });

  it('un servicio eliminado se trata como no encontrado', async () => {
    httpClient.mockResolvedValue({ success: true, data: { ...SERVICIO, status: 'DELETED' } });
    const error = await obtenerServicioAdmin('s1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
  });

  it('crea, actualiza con updatedAt, activa, oculta, elimina y reordena', async () => {
    httpClient.mockResolvedValue({ success: true, data: SERVICIO });
    const cuerpo = aCuerpoServicio(desdeServicio(SERVICIO));

    await crearServicio(cuerpo);
    expect(httpClient).toHaveBeenLastCalledWith('/api/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });

    await actualizarServicio('s1', cuerpo, 'v1');
    expect(httpClient).toHaveBeenLastCalledWith('/api/services/s1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...cuerpo, updatedAt: 'v1' }),
    });

    await activarServicio('s1');
    expect(httpClient).toHaveBeenLastCalledWith('/api/services/s1/activate', { method: 'POST' });
    await ocultarServicio('s1');
    expect(httpClient).toHaveBeenLastCalledWith('/api/services/s1/hide', { method: 'POST' });
    await eliminarServicio('s1');
    expect(httpClient).toHaveBeenLastCalledWith('/api/services/s1', { method: 'DELETE' });
    await reordenarServicios(['b', 'a']);
    expect(httpClient).toHaveBeenLastCalledWith('/api/services/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orden: ['b', 'a'] }),
    });
  });

  it('crear y actualizar fallan con un mensaje si la respuesta no es de éxito', async () => {
    httpClient.mockResolvedValue({ success: false });
    const cuerpo = aCuerpoServicio(formularioServicioVacio());
    await expect(crearServicio(cuerpo)).rejects.toThrow('crear el servicio');
    await expect(actualizarServicio('s1', cuerpo, 'v1')).rejects.toThrow('guardar el servicio');
    await expect(obtenerServicioAdmin('s1')).rejects.toThrow('leer el servicio');
  });
});

describe('orden (AC4.4.3)', () => {
  it('mueve un lugar sin salirse de los extremos', () => {
    expect(moverServicio(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moverServicio(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moverServicio(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moverServicio(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
    expect(moverServicio(['a', 'b'], 5, -1)).toEqual(['a', 'b']);
  });

  it('un servicio nuevo va después del mayor orden actual', () => {
    expect(ordenAlFinal([])).toBe(0);
    expect(ordenAlFinal([{ orden: 0 }, { orden: 4 }, { orden: 2 }])).toBe(5);
  });
});

describe('formulario (AC4.4.7)', () => {
  it('carga el español y la galería del servicio guardado', () => {
    expect(desdeServicio(SERVICIO)).toEqual({
      titulo: 'Diseño arquitectónico',
      resumen: 'Planos y licencias',
      cuerpo: 'Primer párrafo.\n\nSegundo párrafo.',
      fotos: [FOTO],
    });
  });

  it('pide título, resumen y descripción en español', () => {
    expect(validarServicio(formularioServicioVacio())).toEqual({
      titulo: 'Escriba el título.',
      resumen: 'Escriba el resumen.',
      cuerpo: 'Escriba la descripción del servicio.',
    });
    expect(validarServicio(desdeServicio(SERVICIO))).toEqual({});
  });

  it('la descripción es texto plano: rechaza etiquetas HTML', () => {
    const e = validarServicio({ ...desdeServicio(SERVICIO), cuerpo: 'Hola <b>mundo</b>' });
    expect(e.cuerpo).toMatch(/sin etiquetas HTML/);
    expect(validarServicio({ ...desdeServicio(SERVICIO), cuerpo: 'Área < 100 m²' }).cuerpo).toBe(
      undefined,
    );
  });

  it('envía solo el español (el backend traduce), recortado y con párrafos normalizados', () => {
    const cuerpo = aCuerpoServicio(
      { titulo: ' Título ', resumen: ' Resumen ', cuerpo: 'Uno.\r\n\r\nDos.\r\n', fotos: [FOTO] },
      3,
    );
    expect(cuerpo).toEqual({
      titulo: { es: 'Título' },
      resumen: { es: 'Resumen' },
      cuerpo: { es: 'Uno.\n\nDos.' },
      fotos: [FOTO],
      orden: 3,
    });
    expect(aCuerpoServicio(formularioServicioVacio())).not.toHaveProperty('orden');
  });
});

describe('estado de la traducción (AC0.5.11)', () => {
  it('«Actualizada» con inglés y sin pendiente; «Pendiente» en el resto', () => {
    expect(estadoTraduccion({ es: 'a', en: 'b' })).toBe('Actualizada');
    expect(estadoTraduccion({ es: 'a', en: 'b', enPendiente: true })).toBe('Pendiente');
    expect(estadoTraduccion({ es: 'a', en: '  ' })).toBe('Pendiente');
    expect(estadoTraduccion({ es: 'a' })).toBe('Pendiente');
    expect(estadoTraduccion(undefined)).toBe('Pendiente');
  });

  it('cuenta los campos con el inglés pendiente', () => {
    expect(traduccionesPendientesServicio(SERVICIO)).toBe(0);
    const pendiente = {
      ...SERVICIO,
      titulo: { es: 'x', en: 'y', enPendiente: true },
      cuerpo: { es: 'x' },
    } as unknown as Service;
    expect(traduccionesPendientesServicio(pendiente)).toBe(2);
  });
});
