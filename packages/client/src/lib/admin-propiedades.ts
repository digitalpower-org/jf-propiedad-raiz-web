import type { PropertyDetail } from '@jf/shared-types';
import { ApiError } from './api-error';
import { httpClient } from './http-client';

export type EstadoInmuebleAdmin = 'ACTIVE' | 'HIDDEN';
export type OperacionInmueble = 'VENTA' | 'ALQUILER' | 'PROYECTO_SOBRE_PLANOS';

/**
 * Ítem del listado de admin (AC4.1.1). Contrato acordado con backend para
 * `GET /api/v1/admin/properties`: sin DELETED, una sola llamada.
 */
export interface InmuebleAdmin {
  readonly id: string;
  readonly codigo: string;
  readonly slug: string;
  readonly titulo: { readonly es: string; readonly en?: string };
  readonly operacion: OperacionInmueble;
  readonly status: EstadoInmuebleAdmin;
  readonly destacada: boolean;
  readonly updatedAt: string;
}

const PAGINA_ADMIN = 50;

/**
 * Todos los inmuebles no eliminados del panel (AC4.1.1). El backend pagina por cursor (máx. 50);
 * se sigue `nextCursor` hasta el final. Un cursor repetido corta el ciclo.
 */
export async function listarInmueblesAdmin(): Promise<readonly InmuebleAdmin[]> {
  const todos: InmuebleAdmin[] = [];
  const vistos = new Set<string>();
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ limit: String(PAGINA_ADMIN) });
    if (cursor) query.set('cursor', cursor);
    const res = await httpClient<{ items: readonly InmuebleAdmin[]; nextCursor?: string | null }>(
      `/api/admin/properties?${query.toString()}`,
    );
    if (!res.success) break;
    todos.push(...res.data.items);
    if (cursor) vistos.add(cursor);
    cursor = res.data.nextCursor ?? undefined;
  } while (cursor && !vistos.has(cursor));
  return todos;
}

function accion(id: string, verbo: 'hide' | 'activate'): Promise<unknown> {
  return httpClient(`/api/properties/${encodeURIComponent(id)}/${verbo}`, { method: 'POST' });
}

export async function ocultarInmueble(id: string): Promise<void> {
  await accion(id, 'hide');
}

export async function activarInmueble(id: string): Promise<void> {
  await accion(id, 'activate');
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/**
 * Detalle de un inmueble para el editor, también si está oculto. Va por la ruta de admin del BFF
 * (con sesión), que envía la identidad del admin; la ruta pública no la envía. Un inmueble
 * eliminado se trata como no encontrado (el backend aún lo devuelve con sesión de admin).
 */
export async function obtenerInmuebleAdmin(id: string): Promise<PropertyDetail> {
  const res = await httpClient<PropertyDetail>(`/api/admin/properties/${encodeURIComponent(id)}`);
  if (!res.success) throw new Error('Respuesta inesperada al leer el inmueble.');
  if (res.data.status === 'DELETED') {
    throw new ApiError({ code: 'PROPERTY_NOT_FOUND', message: 'Inmueble eliminado', status: 404 });
  }
  return res.data;
}

/** Crea un inmueble (queda HIDDEN con su código asignado, AC4.1.2). */
export async function crearInmueble(cuerpo: Record<string, unknown>): Promise<PropertyDetail> {
  const res = await httpClient<PropertyDetail>('/api/properties', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(cuerpo),
  });
  if (!res.success) throw new Error('Respuesta inesperada al crear el inmueble.');
  return res.data;
}

/** Actualiza un inmueble; `updatedAt` permite al backend responder 409 si cambió (AC4.1.8). */
export async function actualizarInmueble(
  id: string,
  cuerpo: Record<string, unknown>,
  updatedAt: string,
): Promise<PropertyDetail> {
  const res = await httpClient<PropertyDetail>(`/api/properties/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ ...cuerpo, updatedAt }),
  });
  if (!res.success) throw new Error('Respuesta inesperada al guardar el inmueble.');
  return res.data;
}

/** «Eliminar» es un soft delete: deja de ser público y sale del panel (AC4.1.7). */
export async function eliminarInmueble(id: string): Promise<void> {
  await httpClient(`/api/properties/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
