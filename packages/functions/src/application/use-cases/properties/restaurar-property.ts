import type { UseCase } from '../../use-case';
import type { Logger } from '../../ports/logger';
import type {
  RestaurarPropertyResult,
  PropertyTransitionRepository,
} from '../../ports/properties-repository';
import type { ClavesMedia, MediaStorageConRestauracion } from '../../ports/media-storage';
import type { RevalidateContent } from '../../revalidation/revalidate-content';
import { conLeaseDeTransicion } from './lease-transicion';
import { ManifiestoMediaInvalido } from './media-claves';

export interface RestaurarPropertyCommand {
  readonly idOrSlug: string;
}

/**
 * US1.11 — Restaurar un inmueble desde estado `DELETED` a `HIDDEN`.
 * Cuando el inmueble está `DELETED`:
 *   1. Adquiere bloqueo de transición (`acquireTransitionLock`).
 *   2. Parsea claves de media via `lease.leerClaves`.
 *   3. Si hay media: restaura derivados (`restaurarDerivados`) bajo fase `media` del lease.
 *      Si faltan archivos archivados, aborta con 409 sin tocar Firestore.
 *   4. Confirma restauración en Firestore (`properties.restore`) bajo `lease.confirmar`,
 *      moviendo `DELETED` a `HIDDEN` y eliminando `deletedAt` y `expiresAt`.
 *   5. Revalida caché `'propiedades'`.
 *   6. Si la media fue restaurada, purga archivo (`purgarDerivadosArchivados`)
 *      bajo fase `media` del lease. La revalidación se registra pero no condiciona
 *      la purga; un fallo de limpieza se registra y no falla la restauración.
 * Cuando el inmueble NO está `DELETED` (ej. `ACTIVE` o `HIDDEN` con retención residual o no-op verdadero):
 *   - NO decodifica media, NO toca R2, NO revalida.
 *   - Confirma restauración bajo lease (`properties.restore`), limpiando retención residual si presente.
 *   - Devuelve propiedad actual.
 */
export class RestaurarPropertyUseCase implements UseCase<
  RestaurarPropertyCommand,
  RestaurarPropertyResult
> {
  constructor(
    private readonly properties: PropertyTransitionRepository,
    private readonly revalidateContent: Pick<RevalidateContent, 'revalidate'>,
    private readonly mediaStorage: Pick<
      MediaStorageConRestauracion,
      'restaurarDerivados' | 'purgarDerivadosArchivados'
    >,
    private readonly logger: Logger,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(command: RestaurarPropertyCommand): Promise<RestaurarPropertyResult> {
    const lock = await this.properties.acquireTransitionLock(command.idOrSlug);
    const { properties, logger, now } = this;
    const contexto = { lock, properties, logger, now, operacion: 'restore' };
    return conLeaseDeTransicion(contexto, async (lease) => {
      const esEliminado = lock.property.status === 'DELETED';

      if (!esEliminado) {
        // No-op restore: solo confirma limpieza residual
        const resultado = await lease.confirmar(() =>
          properties.restore(lock.id, { lockToken: lock.lockToken }),
        );
        logger.info('property_restore_noop', {
          id: lock.id,
          status: lock.property.status,
          operacion: 'restore',
        });
        return resultado;
      }

      // Restauración desde DELETED: media + Firestore + revalidación + purga
      let claves: ClavesMedia;
      try {
        claves = lease.leerClaves(lock.property);
      } catch (error) {
        if (error instanceof ManifiestoMediaInvalido) {
          logger.error('property_restore_invalid_manifest', error, { id: lock.id });
          await lease.confirmar(() => properties.retirarExpiracion(lock.id, lock.lockToken));
        }
        throw error;
      }

      const hayMedia = claves.foto.length + claves.panorama.length > 0;

      if (hayMedia) {
        // Fase media: restaurar derivados desde archivo
        await lease.media('restore', (guardia) =>
          this.mediaStorage.restaurarDerivados({ claves, antesDeSolicitarR2: guardia }),
        );
      }

      // Confirmar restauración en Firestore
      const resultado = await lease.confirmar(() =>
        properties.restore(lock.id, { lockToken: lock.lockToken }),
      );

      // Revalidar caché de propiedades
      const { ok } = await this.revalidateContent.revalidate('propiedades');

      // La revalidación no condiciona la purga: el restore ya está confirmado.
      if (hayMedia) {
        try {
          await lease.media('purga', (antesDeSolicitarR2) =>
            this.mediaStorage.purgarDerivadosArchivados({ claves, antesDeSolicitarR2 }),
          );
        } catch (error) {
          logger.error('property_restore_media_purge_failed', error, {
            id: lock.id,
            operacion: 'restore',
            claves,
          });
        }
      }

      logger.info('property_restored', {
        id: lock.id,
        hayMedia,
        revalidado: ok,
        operacion: 'restore',
      });

      return resultado;
    });
  }
}
