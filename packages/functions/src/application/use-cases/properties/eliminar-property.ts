import type { UseCase } from '../../use-case';
import type { Logger } from '../../ports/logger';
import type {
  EliminarPropertyResult,
  PropertyTransitionLock,
  PropertyTransitionRepository,
} from '../../ports/properties-repository';
import type {
  ClavesMedia,
  DerivadoFaltante,
  MediaStorageConArchivo,
  ModoArchivoDerivados,
} from '../../ports/media-storage';
import type { RevalidateContent } from '../../revalidation/revalidate-content';
import { conLeaseDeTransicion } from './lease-transicion';
import { ManifiestoMediaInvalido } from './media-claves';

export interface EliminarPropertyCommand {
  readonly idOrSlug: string;
}

function modoDeArchivo(lock: PropertyTransitionLock): ModoArchivoDerivados {
  if (lock.property.status !== 'DELETED') return 'nueva';
  return lock.expiresAt === undefined ? 'eliminada-sin-vencimiento' : 'reintento-con-vencimiento';
}

/**
 * US1.7 / US4.1 — Soft delete de un inmueble (cambia a `DELETED`).
 * Nunca borrado físico. Tras la escritura se revalida (US0.3).
 */
export class EliminarPropertyUseCase implements UseCase<
  EliminarPropertyCommand,
  EliminarPropertyResult
> {
  constructor(
    private readonly properties: PropertyTransitionRepository,
    private readonly revalidateContent: Pick<RevalidateContent, 'revalidate'>,
    private readonly mediaStorage: Pick<
      MediaStorageConArchivo,
      'archivarDerivados' | 'limpiarOriginales'
    >,
    private readonly logger: Logger,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(command: EliminarPropertyCommand): Promise<EliminarPropertyResult> {
    const lock = await this.properties.acquireTransitionLock(command.idOrSlug);
    const { properties, logger, now } = this;
    const contexto = { lock, properties, logger, now, operacion: 'delete' };
    return conLeaseDeTransicion(contexto, async (lease) => {
      let claves: ClavesMedia;
      try {
        claves = lease.leerClaves(lock.property);
      } catch (error) {
        if (error instanceof ManifiestoMediaInvalido) {
          logger.error('property_delete_invalid_manifest', error, { id: lock.id });
          await lease.confirmar(() => properties.retirarExpiracion(lock.id, lock.lockToken));
        }
        throw error;
      }
      const hayMedia = claves.foto.length + claves.panorama.length > 0;
      const faltantes = hayMedia
        ? await lease.media('archivo', (guardia) =>
            this.archivar(claves, modoDeArchivo(lock), guardia),
          )
        : [];
      const completo = faltantes.length === 0;
      const resultado = await lease.confirmar(() =>
        properties.softDelete(lock.id, { lockToken: lock.lockToken, fijarExpiracion: completo }),
      );
      const { ok } = await this.revalidateContent.revalidate('propiedades');
      if (hayMedia && completo && ok) {
        try {
          await lease.media('limpieza', (antesDeSolicitarR2) =>
            this.mediaStorage.limpiarOriginales({ claves, antesDeSolicitarR2 }),
          );
        } catch (error) {
          logger.error('property_delete_media_cleanup_failed', error, {
            id: lock.id,
            operacion: 'delete',
            claves,
          });
        }
      }
      if (!completo) logger.warn('property_delete_media_incomplete', { id: lock.id, faltantes });
      logger.info('property_deleted', { id: lock.id, completo });
      return resultado;
    });
  }

  private async archivar(
    claves: ClavesMedia,
    modo: ModoArchivoDerivados,
    antesDeSolicitarR2: () => void,
  ) {
    const faltantes: (DerivadoFaltante & { readonly recurso: keyof ClavesMedia })[] = [];
    for (const recurso of ['foto', 'panorama'] as const) {
      if (!claves[recurso].length) continue;
      antesDeSolicitarR2();
      const archivo = await this.mediaStorage.archivarDerivados({
        claves: claves[recurso],
        recurso,
        modo,
        antesDeSolicitarR2,
      });
      faltantes.push(...archivo.faltantes.map((faltante) => ({ ...faltante, recurso })));
    }
    return faltantes;
  }
}
