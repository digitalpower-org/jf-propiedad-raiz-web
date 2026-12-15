import type { RecursoMedia } from '@jf/shared-types';

/**
 * Resultado de presignar una subida a R2 (US1.8).
 */
export interface PresignPutResult {
  readonly url: string;
  readonly key: string;
  readonly expiresInSeconds: number;
}

/**
 * Resultado de confirmar una subida y generar derivados (US1.9).
 */
export interface ConfirmarSubidaResult {
  readonly derivados: readonly { readonly clave: string; readonly ancho: number }[];
}

/**
 * Puerto de almacenamiento de media en Cloudflare R2 (US1.8, US1.9).
 * Implementado por el adaptador R2.
 *
 * No conoce Express, HTTP ni el navegador: solo expone operaciones de negocio.
 */
export interface MediaStorage {
  /**
   * Genera una URL PUT presignada para subir un objeto a `pending/`.
   * Valida el rol de administrador y el tipo MIME antes de firmar.
   */
  readonly presignPut: (nombre: string, mimeType: string) => Promise<PresignPutResult>;

  /**
   * Confirma que un archivo se subió a `pending/`, lo valida por cabecera
   * (tipo → peso → dimensiones mínimas → tope de píxeles → proporción),
   * genera derivados WebP y elimina el original.
   */
  readonly confirmarSubida: (key: string, recurso: RecursoMedia) => Promise<ConfirmarSubidaResult>;

  /**
   * Elimina los derivados WebP de un recurso bajo `derivados/<recurso>/`.
   * No toca el original: solo borra los derivados indicados por `claves`.
   */
  readonly deleteDerivados: (claves: readonly string[], recurso: RecursoMedia) => Promise<void>;
}

export type ModoArchivoDerivados =
  'nueva' | 'reintento-con-vencimiento' | 'eliminada-sin-vencimiento';

export interface ArchivarDerivadosRequest {
  readonly claves: readonly string[];
  readonly recurso: RecursoMedia;
  readonly modo: ModoArchivoDerivados;
  /** Puede rechazar antes de cada operación de R2; no cancela una operación ya emitida. */
  readonly antesDeSolicitarR2: () => void | Promise<void>;
}

export interface DerivadoFaltante {
  readonly clave: string;
  readonly motivo: 'ausente' | 'sin-fuente-verificable';
}

export interface ArchivarDerivadosResult {
  readonly faltantes: readonly DerivadoFaltante[];
}

export interface MediaStorageConArchivo extends MediaStorage {
  readonly archivarDerivados: (
    request: ArchivarDerivadosRequest,
  ) => Promise<ArchivarDerivadosResult>;
  readonly limpiarOriginales: (request: DerivadosArchivadosRequest) => Promise<void>;
}

/** El adaptador solo lo emite si la solicitud fue rechazada sin efectos inciertos. */
export class RechazoDefinitivoMedia extends Error {
  constructor(readonly cause: Error) {
    super(cause.message);
  }
}

export interface ClavesMedia {
  readonly foto: readonly string[];
  readonly panorama: readonly string[];
}

export interface DerivadosArchivadosRequest {
  readonly claves: ClavesMedia;
  readonly antesDeSolicitarR2: ArchivarDerivadosRequest['antesDeSolicitarR2'];
}

export interface MediaStorageConRestauracion {
  /** Comprueba el manifiesto completo antes de copiar. No elimina el archivo. */
  readonly restaurarDerivados: (request: DerivadosArchivadosRequest) => Promise<void>;

  /** El llamador solo puede solicitar la purga tras confirmar la restauración. */
  readonly purgarDerivadosArchivados: (request: DerivadosArchivadosRequest) => Promise<void>;
}
