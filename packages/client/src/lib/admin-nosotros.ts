import type { Foto, Translatable } from '@jf/shared-types';
import { httpClient } from './http-client';

/** Máximo de caracteres del extracto (AC4.5.3; el backend responde 422 si se supera). */
export const MAX_EXTRACTO = 500;

/** Documento Nosotros tal como lo devuelve `GET /api/about` (D25). */
export interface AboutAdmin {
  readonly titulo: Translatable;
  readonly extracto: Translatable;
  readonly secciones: readonly {
    readonly id: string;
    readonly titulo: Translatable;
    readonly cuerpo: Translatable;
  }[];
  readonly equipo: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly cargo: Translatable;
    readonly descripcion?: Translatable;
    readonly foto?: Foto;
  }[];
  readonly updatedAt: string;
}

/** Sección editable: solo español (US4.5: el editor no expone el inglés). */
export interface SeccionForm {
  readonly id: string;
  readonly titulo: string;
  readonly cuerpo: string;
}

export interface IntegranteForm {
  readonly id: string;
  readonly nombre: string;
  readonly cargo: string;
  readonly descripcion: string;
  /** Una sola foto con sus derivados (AC4.5.2). */
  readonly foto?: Foto | undefined;
}

export interface FormNosotros {
  readonly titulo: string;
  readonly extracto: string;
  readonly secciones: readonly SeccionForm[];
  readonly equipo: readonly IntegranteForm[];
}

export function desdeAbout(about: AboutAdmin): FormNosotros {
  return {
    titulo: about.titulo.es,
    extracto: about.extracto.es,
    secciones: about.secciones.map((s) => ({ id: s.id, titulo: s.titulo.es, cuerpo: s.cuerpo.es })),
    equipo: about.equipo.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      cargo: p.cargo.es,
      descripcion: p.descripcion?.es ?? '',
      ...(p.foto ? { foto: p.foto } : {}),
    })),
  };
}

/** Id estable para un elemento nuevo; el backend solo exige que no esté vacío. */
export function nuevoId(prefijo: 'seccion' | 'integrante' | 'empresa'): string {
  return `${prefijo}-${crypto.randomUUID()}`;
}

/** Mueve el elemento `i` una posición (`-1` antes, `1` después); fuera de rango no cambia nada. */
export function mover<T>(lista: readonly T[], i: number, paso: -1 | 1): T[] {
  const j = i + paso;
  const copia = [...lista];
  if (i < 0 || i >= lista.length || j < 0 || j >= lista.length) return copia;
  [copia[i], copia[j]] = [copia[j]!, copia[i]!];
  return copia;
}

type Errores = Record<string, string>;

/** Validación en el cliente con las reglas del backend (AC4.5.1, AC4.5.3). */
export function validarNosotros(v: FormNosotros): Errores {
  const errores: Errores = {};
  if (!v.titulo.trim()) errores.titulo = 'Escriba el título de la página.';
  if (!v.extracto.trim()) errores.extracto = 'Escriba el extracto que se muestra en la portada.';
  else if (v.extracto.length > MAX_EXTRACTO)
    errores.extracto = `El extracto no puede pasar de ${MAX_EXTRACTO} caracteres.`;
  v.secciones.forEach((s, i) => {
    if (!s.titulo.trim()) errores[`secciones.${i}.titulo`] = 'Escriba el título de la sección.';
    if (!s.cuerpo.trim()) errores[`secciones.${i}.cuerpo`] = 'Escriba el texto de la sección.';
  });
  v.equipo.forEach((p, i) => {
    if (!p.nombre.trim()) errores[`equipo.${i}.nombre`] = 'Escriba el nombre.';
    if (!p.cargo.trim()) errores[`equipo.${i}.cargo`] = 'Escriba el cargo.';
  });
  return errores;
}

interface TraducibleEntrada {
  readonly es: string;
  readonly en?: string;
  readonly autoTranslate?: boolean;
}

/**
 * Campo traducible para el PUT. El editor solo escribe español, así que el inglés guardado se
 * reenvía únicamente si el español no cambió: el backend lo conserva sin volver a traducir. Si el
 * español cambió (o el campo es nuevo) no se envía `en` y el backend traduce al guardar
 * (US0.5, AC4.5.4). Se compara con el valor original del mismo elemento (por id), así que
 * reordenar no provoca traducciones de más. Un campo «Pendiente» tampoco reenvía su inglés: el
 * backend lo tomaría como escrito a mano y lo marcaría «Actualizada» (AC0.5.4, AC0.5.6).
 */
export function traducible(es: string, original?: Translatable): TraducibleEntrada {
  const texto = es.trim();
  const autoTranslate = original?.autoTranslate;
  const base = autoTranslate === undefined ? { es: texto } : { es: texto, autoTranslate };
  const vigente = original?.en && original.enPendiente !== true && original.es.trim() === texto;
  if (vigente) return { ...base, en: original.en };
  return base;
}

/** Cuerpo de `PUT /api/about` a partir del formulario y el documento cargado. */
export function aCuerpoNosotros(v: FormNosotros, original: AboutAdmin) {
  const seccionesPrevias = new Map(original.secciones.map((s) => [s.id, s]));
  const equipoPrevio = new Map(original.equipo.map((p) => [p.id, p]));
  return {
    titulo: traducible(v.titulo, original.titulo),
    extracto: traducible(v.extracto, original.extracto),
    secciones: v.secciones.map((s) => {
      const previa = seccionesPrevias.get(s.id);
      return {
        id: s.id,
        titulo: traducible(s.titulo, previa?.titulo),
        cuerpo: traducible(s.cuerpo, previa?.cuerpo),
      };
    }),
    equipo: v.equipo.map((p) => {
      const previo = equipoPrevio.get(p.id);
      const descripcion = p.descripcion.trim();
      return {
        id: p.id,
        nombre: p.nombre.trim(),
        cargo: traducible(p.cargo, previo?.cargo),
        ...(descripcion ? { descripcion: traducible(descripcion, previo?.descripcion) } : {}),
        ...(p.foto ? { foto: p.foto } : {}),
      };
    }),
  };
}

/** Lee el documento Nosotros para el editor. */
export async function obtenerNosotrosAdmin(): Promise<AboutAdmin> {
  const res = await httpClient<AboutAdmin>('/api/about');
  if (!res.success) throw new Error('Respuesta inesperada al leer Nosotros.');
  return res.data;
}

/** Guarda Nosotros; `updatedAt` permite al backend responder 409 si cambió (AC4.5.5). */
export async function guardarNosotros(
  cuerpo: ReturnType<typeof aCuerpoNosotros>,
  updatedAt: string,
): Promise<AboutAdmin> {
  const res = await httpClient<AboutAdmin>('/api/about', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...cuerpo, updatedAt }),
  });
  if (!res.success) throw new Error('Respuesta inesperada al guardar Nosotros.');
  return res.data;
}

/** Cuántos campos quedaron con el inglés pendiente tras guardar (indicador de AC4.5.4). */
export function traduccionesPendientes(about: AboutAdmin): number {
  const campos: (Translatable | undefined)[] = [
    about.titulo,
    about.extracto,
    ...about.secciones.flatMap((s) => [s.titulo, s.cuerpo]),
    ...about.equipo.flatMap((p) => [p.cargo, p.descripcion]),
  ];
  return campos.filter((c) => c?.enPendiente === true).length;
}
