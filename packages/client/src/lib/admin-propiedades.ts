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
