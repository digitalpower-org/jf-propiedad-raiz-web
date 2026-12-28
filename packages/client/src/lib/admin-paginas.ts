/** Editores de textos legales (US4.6) y empresas aliadas (US4.7): formularios y llamadas al BFF. */
import type { Foto, Translatable } from '@jf/shared-types';
import { traducible, type SeccionForm } from './admin-nosotros';
import { ApiError } from './api-error';
import { httpClient } from './http-client';
import type { ContenidoLegal, DocumentoLegal } from './textos-legales';

type Errores = Record<string, string>;

async function guardarEn<T>(ruta: string, cuerpo: object): Promise<T> {
  const res = await httpClient<T>(ruta, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!res.success) throw new Error('Respuesta inesperada al guardar.');
  return res.data;
}

// ---- Textos legales ----

export interface FormLegal {
  readonly introduccion: string;
  readonly secciones: readonly SeccionForm[];
  readonly borrador: boolean;
}

export const desdeLegal = (texto: ContenidoLegal): FormLegal => ({
  introduccion: texto.introduccion.es,
  secciones: texto.secciones.map((s) => ({ id: s.id, titulo: s.titulo.es, cuerpo: s.cuerpo.es })),
  borrador: texto.borrador,
});

export function validarLegal(v: FormLegal): Errores {
  const errores: Errores = {};
  if (!v.introduccion.trim()) errores.introduccion = 'Escriba la introducción.';
  v.secciones.forEach((s, i) => {
    if (!s.cuerpo.trim()) errores[`secciones.${i}.cuerpo`] = 'Escriba el texto del punto.';
  });
  return errores;
}

/** Cuerpo del PUT: el inglés vigente se reenvía solo si el español no cambió (ver `traducible`). */
export function aCuerpoLegal(v: FormLegal, original: ContenidoLegal) {
  const previas = new Map(original.secciones.map((s) => [s.id, s]));
  return {
    introduccion: traducible(v.introduccion, original.introduccion),
    secciones: v.secciones.map((s) => ({
      id: s.id,
      titulo: traducible(s.titulo, previas.get(s.id)?.titulo),
      cuerpo: traducible(s.cuerpo, previas.get(s.id)?.cuerpo),
    })),
    borrador: v.borrador,
    updatedAt: original.updatedAt,
  };
}

/** Texto guardado; si nadie lo ha editado (404), el texto base que ya muestra el sitio. */
export async function obtenerLegalAdmin(
  documento: DocumentoLegal,
  base: ContenidoLegal,
): Promise<ContenidoLegal> {
  try {
    const res = await httpClient<ContenidoLegal>(`/api/legal/${documento}`);
    if (!res.success) throw new Error('Respuesta inesperada al leer el texto legal.');
    return res.data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return base;
    throw error;
  }
}

export const guardarLegal = (documento: DocumentoLegal, cuerpo: ReturnType<typeof aCuerpoLegal>) =>
  guardarEn<ContenidoLegal>(`/api/legal/${documento}`, cuerpo);

export function pendientesLegal(texto: ContenidoLegal): number {
  const campos: Translatable[] = [
    texto.introduccion,
    ...texto.secciones.flatMap((s) => [s.titulo, s.cuerpo]),
  ];
  return campos.filter((c) => c.enPendiente === true).length;
}

// ---- Empresas aliadas ----

export interface AliadosAdmin {
  readonly empresas: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly enlace?: string;
    readonly logo?: Foto;
  }[];
  readonly updatedAt: string | null;
}

export interface FormAliados {
  readonly empresas: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly enlace: string;
    readonly logo?: Foto | undefined;
  }[];
}

export const desdeAliados = (aliados: AliadosAdmin): FormAliados => ({
  empresas: aliados.empresas.map((e) => ({ ...e, enlace: e.enlace ?? '' })),
});

/** «www.empresa.com» → «https://www.empresa.com»; `null` si no es una dirección web. */
export function normalizarEnlace(texto: string): string | null {
  const limpio = texto.trim();
  const conProtocolo = /^[a-z][a-z\d+.-]*:/i.test(limpio) ? limpio : `https://${limpio}`;
  try {
    const url = new URL(conProtocolo);
    const esWeb = url.protocol === 'https:' || url.protocol === 'http:';
    return esWeb && url.hostname.includes('.') ? url.href : null;
  } catch {
    return null;
  }
}

export function validarAliados(v: FormAliados): Errores {
  const errores: Errores = {};
  v.empresas.forEach((e, i) => {
    if (!e.nombre.trim()) errores[`empresas.${i}.nombre`] = 'Escriba el nombre de la empresa.';
    if (e.enlace.trim() && !normalizarEnlace(e.enlace))
      errores[`empresas.${i}.enlace`] = 'Escriba una dirección web, por ejemplo www.empresa.com.';
  });
  return errores;
}

export function aCuerpoAliados(v: FormAliados, updatedAt: string | null) {
  return {
    empresas: v.empresas.map((e) => {
      const enlace = e.enlace.trim() ? normalizarEnlace(e.enlace) : null;
      return {
        id: e.id,
        nombre: e.nombre.trim(),
        ...(enlace ? { enlace } : {}),
        ...(e.logo ? { logo: e.logo } : {}),
      };
    }),
    updatedAt,
  };
}

export async function obtenerAliadosAdmin(): Promise<AliadosAdmin> {
  const res = await httpClient<AliadosAdmin>('/api/partners');
  if (!res.success) throw new Error('Respuesta inesperada al leer las empresas aliadas.');
  return res.data;
}

export const guardarAliados = (cuerpo: ReturnType<typeof aCuerpoAliados>) =>
  guardarEn<AliadosAdmin>('/api/partners', cuerpo);
