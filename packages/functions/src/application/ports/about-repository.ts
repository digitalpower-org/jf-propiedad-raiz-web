// Puerto de persistencia del documento Nosotros (MT2.4).
// Implementado por Firestore.

import type { Foto, Translatable } from '@jf/shared-types';

export interface SeccionAbout {
  readonly id: string;
  readonly titulo: Translatable;
  readonly cuerpo: Translatable;
}

export interface IntegranteEquipo {
  readonly id: string;
  readonly nombre: string;
  readonly cargo: Translatable;
  readonly descripcion?: Translatable;
  /** Una sola foto por integrante, con sus derivados (AC4.5.2). */
  readonly foto?: Foto;
}

export interface AboutDto {
  readonly titulo: Translatable;
  readonly extracto: Translatable;
  readonly secciones: readonly SeccionAbout[];
  readonly equipo: readonly IntegranteEquipo[];
  readonly updatedAt: string;
}

/**
 * Campo traducible al guardar. `enPendiente` solo lo fija el paso de traducción de la capa de
 * aplicación (AC0.5.5, AC0.5.11) para que el repositorio lo persista; presentación nunca lo copia
 * del cuerpo de la petición (AC0.5.10).
 */
export interface TextoTraducibleInput {
  readonly es: string;
  readonly en?: string;
  readonly autoTranslate?: boolean;
  readonly enPendiente?: boolean;
}

export interface AboutDtoInput {
  readonly titulo: TextoTraducibleInput;
  readonly extracto: TextoTraducibleInput;
  readonly secciones: readonly {
    readonly id: string;
    readonly titulo: TextoTraducibleInput;
    readonly cuerpo: TextoTraducibleInput;
  }[];
  readonly equipo: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly cargo: TextoTraducibleInput;
    readonly descripcion?: TextoTraducibleInput;
    readonly foto?: Foto;
  }[];
}

export interface AboutRepository {
  readonly obtener: () => Promise<AboutDto | null>;
  readonly guardar: (input: AboutDtoInput, expectedUpdatedAt: string) => Promise<AboutDto>;
}
