// Puertos de los documentos únicos editables desde el panel: textos legales (US4.6) y
// empresas aliadas (US4.7). Cada uno vive en un documento de `pages/`.

import type { Foto, Translatable } from '@jf/shared-types';

export const DOCUMENTOS_LEGALES = [
  'terminos',
  'aviso-de-privacidad',
  'politica-de-tratamiento-de-datos',
] as const;

export type DocumentoLegal = (typeof DOCUMENTOS_LEGALES)[number];

export interface SeccionLegal {
  readonly id: string;
  /** Vacío si el punto no lleva título. */
  readonly titulo: Translatable;
  /** Texto plano: párrafos separados por una línea en blanco; `- ` al inicio marca una viñeta. */
  readonly cuerpo: Translatable;
}

export interface TextoLegalContenido {
  readonly introduccion: Translatable;
  readonly secciones: readonly SeccionLegal[];
  /** Muestra el aviso «borrador sujeto a revisión jurídica» (AC5.3.1). */
  readonly borrador: boolean;
}

export interface TextoLegalDto extends TextoLegalContenido {
  readonly updatedAt: string;
}

export interface EmpresaAliada {
  readonly id: string;
  /** No se traduce: es un nombre propio. */
  readonly nombre: string;
  readonly enlace?: string;
  readonly logo?: Foto;
}

export interface AliadosContenido {
  readonly empresas: readonly EmpresaAliada[];
}

export interface AliadosDto extends AliadosContenido {
  /** `null` mientras nadie haya guardado la lista. */
  readonly updatedAt: string | null;
}

/**
 * `esperado` es el `updatedAt` leído al abrir el editor, o `null` si el documento no existía.
 * Si ya no coincide, `guardar` lanza `CONFLICT`.
 */
export interface LegalesRepository {
  readonly obtener: (documento: DocumentoLegal) => Promise<TextoLegalDto | null>;
  readonly guardar: (
    documento: DocumentoLegal,
    contenido: TextoLegalContenido,
    esperado: string | null,
  ) => Promise<TextoLegalDto>;
}

export interface AliadosRepository {
  readonly obtener: () => Promise<AliadosDto | null>;
  readonly guardar: (contenido: AliadosContenido, esperado: string | null) => Promise<AliadosDto>;
}
