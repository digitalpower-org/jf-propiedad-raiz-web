/**
 * Servicios del panel (US4.4): listado con estado, editor solo en español (AC4.4.7), galería de
 * obras con el flujo de fotos de inmuebles (AC4.4.6) y orden público (AC4.4.3). Sin React, para
 * probarlo aparte.
 */
import type { Foto, Service, Translatable } from '@jf/shared-types';
import { ApiError } from './api-error';
import { httpClient } from './http-client';

export type EstadoServicioAdmin = 'ACTIVE' | 'HIDDEN';

/** Ítem del listado del panel: la tarjeta pública más su estado (`includeHidden=true`). */
export interface ServicioAdmin {
  readonly id: string;
  readonly slug: string;
  readonly titulo: { readonly es: string; readonly en?: string | undefined };
  readonly orden: number;
  readonly status: EstadoServicioAdmin;
}

interface TarjetaServicio {
  readonly id: string;
  readonly slug: string;
  readonly titulo: { readonly es: string; readonly en?: string | undefined };
  readonly orden: number;
  readonly status?: string | undefined;
}

const PAGINA_ADMIN = 50;
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const ruta = (id: string) => `/api/services/${encodeURIComponent(id)}`;

/**
 * Todos los servicios no eliminados, en su orden público (AC4.4.3). El backend pagina por
 * cursor (máx. 50); se sigue `nextCursor` hasta el final y un cursor repetido corta el ciclo.
 */
export async function listarServiciosAdmin(): Promise<readonly ServicioAdmin[]> {
  const todos: ServicioAdmin[] = [];
  const vistos = new Set<string>();
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ includeHidden: 'true', limit: String(PAGINA_ADMIN) });
    if (cursor) query.set('cursor', cursor);
    const res = await httpClient<{
      items: readonly TarjetaServicio[];
      nextCursor?: string | null;
    }>(`/api/admin/services?${query.toString()}`);
    if (!res.success) break;
    for (const item of res.data.items) {
      todos.push({
        id: item.id,
        slug: item.slug,
        titulo: item.titulo,
        orden: item.orden,
        // Sin estado (backend anterior a US4.4) se asume oculto: nunca se anuncia como público.
        status: item.status === 'ACTIVE' ? 'ACTIVE' : 'HIDDEN',
      });
    }
    if (cursor) vistos.add(cursor);
    cursor = res.data.nextCursor ?? undefined;
  } while (cursor && !vistos.has(cursor));
  return todos;
}

/**
 * Servicio para el editor, también si está oculto: va por la ruta de admin del BFF, que envía la
 * identidad del admin. Un servicio eliminado se trata como no encontrado.
 */
export async function obtenerServicioAdmin(id: string): Promise<Service> {
  const res = await httpClient<Service>(
    `/api/admin/services/${encodeURIComponent(id)}?includeHidden=true`,
  );
  if (!res.success) throw new Error('Respuesta inesperada al leer el servicio.');
  if (res.data.status === 'DELETED') {
    throw new ApiError({ code: 'SERVICE_NOT_FOUND', message: 'Servicio eliminado', status: 404 });
  }
  return res.data;
}

/** Crea un servicio: queda oculto y el backend genera su slug (AC4.4.1). */
export async function crearServicio(cuerpo: CuerpoServicio): Promise<Service> {
  const res = await httpClient<Service>('/api/services', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(cuerpo),
  });
  if (!res.success) throw new Error('Respuesta inesperada al crear el servicio.');
  return res.data;
}

/** Actualiza un servicio; `updatedAt` permite al backend responder 409 si cambió. */
export async function actualizarServicio(
  id: string,
  cuerpo: CuerpoServicio,
  updatedAt: string,
): Promise<Service> {
  const res = await httpClient<Service>(ruta(id), {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ ...cuerpo, updatedAt }),
  });
  if (!res.success) throw new Error('Respuesta inesperada al guardar el servicio.');
  return res.data;
}

export async function activarServicio(id: string): Promise<void> {
  await httpClient(`${ruta(id)}/activate`, { method: 'POST' });
}

export async function ocultarServicio(id: string): Promise<void> {
  await httpClient(`${ruta(id)}/hide`, { method: 'POST' });
}

/** «Eliminar» es un soft delete: deja de ser público (404) y sale del panel (AC4.4.4). */
export async function eliminarServicio(id: string): Promise<void> {
  await httpClient(ruta(id), { method: 'DELETE' });
}

/** Persiste el orden público con los ids en su nuevo orden (AC4.4.3). */
export async function reordenarServicios(ids: readonly string[]): Promise<void> {
  await httpClient('/api/services/reorder', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ orden: ids }),
  });
}

/** Lista con el elemento `indice` movido un lugar (`paso`); fuera de rango la deja igual. */
export function moverServicio<T>(lista: readonly T[], indice: number, paso: -1 | 1): T[] {
  const destino = indice + paso;
  const copia = [...lista];
  if (indice < 0 || indice >= copia.length || destino < 0 || destino >= copia.length) return copia;
  [copia[indice], copia[destino]] = [copia[destino]!, copia[indice]!];
  return copia;
}

/** Orden para un servicio nuevo: al final de la lista, después del mayor `orden` actual. */
export function ordenAlFinal(servicios: readonly { readonly orden: number }[]): number {
  return servicios.reduce((mayor, s) => Math.max(mayor, s.orden + 1), 0);
}

// ---- Formulario ----

/** Solo español (AC4.4.7): el inglés lo traduce el backend al guardar. */
export interface FormServicio {
  titulo: string;
  resumen: string;
  /** Texto plano; los párrafos se separan con una línea en blanco (sin HTML). */
  cuerpo: string;
  /** Galería de obras: orden = posición, la primera es la portada (AC4.4.6). */
  fotos: Foto[];
}

export interface CuerpoServicio {
  readonly titulo: { readonly es: string };
  readonly resumen: { readonly es: string };
  readonly cuerpo: { readonly es: string };
  readonly fotos: Foto[];
  readonly orden?: number;
}

export function formularioServicioVacio(): FormServicio {
  return { titulo: '', resumen: '', cuerpo: '', fotos: [] };
}

export function desdeServicio(s: Service): FormServicio {
  return {
    titulo: s.titulo.es,
    resumen: s.resumen.es,
    cuerpo: s.cuerpo.es,
    fotos: [...(s.fotos ?? [])],
  };
}

export function validarServicio(f: FormServicio): Partial<Record<keyof FormServicio, string>> {
  const e: Partial<Record<keyof FormServicio, string>> = {};
  if (!f.titulo.trim()) e.titulo = 'Escriba el título.';
  if (!f.resumen.trim()) e.resumen = 'Escriba el resumen.';
  if (!f.cuerpo.trim()) e.cuerpo = 'Escriba la descripción del servicio.';
  else if (/<[a-z/!][^>]*>/i.test(f.cuerpo))
    e.cuerpo = 'Escriba texto sin etiquetas HTML; separe los párrafos con una línea en blanco.';
  return e;
}

/**
 * Formulario → cuerpo de POST/PUT. Se envía solo el español: sin `en`, el backend traduce el
 * campo si el español cambió o si aún no tiene inglés (AC0.5.5).
 */
export function aCuerpoServicio(f: FormServicio, orden?: number): CuerpoServicio {
  return {
    titulo: { es: f.titulo.trim() },
    resumen: { es: f.resumen.trim() },
    // Saltos de línea normalizados; los párrafos (línea en blanco) se conservan.
    cuerpo: { es: f.cuerpo.replace(/\r\n?/g, '\n').trim() },
    fotos: [...f.fotos],
    ...(orden === undefined ? {} : { orden }),
  };
}

/** Estado de la traducción de un campo (AC0.5.11): «Actualizada» o «Pendiente». */
export type EstadoTraduccion = 'Actualizada' | 'Pendiente';

export function estadoTraduccion(campo: Translatable | undefined): EstadoTraduccion {
  return campo?.en?.trim() && campo.enPendiente !== true ? 'Actualizada' : 'Pendiente';
}

/** Cuántos campos del servicio quedaron con el inglés pendiente. */
export function traduccionesPendientesServicio(s: Service): number {
  return [s.titulo, s.resumen, s.cuerpo].filter((c) => estadoTraduccion(c) === 'Pendiente').length;
}
