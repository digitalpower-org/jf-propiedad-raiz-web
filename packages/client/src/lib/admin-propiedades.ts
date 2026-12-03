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

export async function listarInmueblesAdmin(): Promise<readonly InmuebleAdmin[]> {
  const res = await httpClient<{ items: readonly InmuebleAdmin[] }>('/api/admin/properties');
  return res.success ? res.data.items : [];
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
