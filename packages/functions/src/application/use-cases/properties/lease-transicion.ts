import { ApiError, errorCode } from '../../../domain/errors/api-error';
import type { Logger } from '../../ports/logger';
import { RechazoDefinitivoMedia, type ClavesMedia } from '../../ports/media-storage';
import type {
  PropertyTransitionLock,
  PropertyTransitionRepository,
} from '../../ports/properties-repository';
import { clavesDeMedia } from './media-claves';

interface ContextoLease {
  readonly lock: PropertyTransitionLock;
  readonly properties: Pick<
    PropertyTransitionRepository,
    'enterTransitionMedia' | 'releaseTransitionLock'
  >;
  readonly operacion: string;
  readonly logger: Logger;
  readonly now: () => number;
}

class LeaseTransicion {
  private fase: 'acquired' | 'media' = 'acquired';
  private etapa = 'adquisición';
  private incierta = false;
  private vencido = false;
  private claves?: ClavesMedia;

  constructor(private readonly contexto: ContextoLease) {}

  leerClaves(property: unknown): ClavesMedia {
    this.claves = clavesDeMedia(property);
    return this.claves;
  }

  private readonly exigirVigente = (): void => {
    if (this.incierta)
      throw new ApiError(errorCode.conflict, 'La transición requiere conciliación');
    this.vencido ||= this.contexto.now() >= this.contexto.lock.lockExpiresAtMs;
    if (this.vencido) throw new ApiError(errorCode.conflict, 'El bloqueo de transición ha vencido');
  };

  async media<T>(etapa: string, solicitar: (guardia: () => void) => Promise<T>): Promise<T> {
    this.etapa = etapa;
    this.exigirVigente();
    if (this.fase === 'acquired') {
      const { properties, lock } = this.contexto;
      await properties.enterTransitionMedia(lock.id, lock.lockToken);
      this.fase = 'media';
      this.exigirVigente();
    }
    try {
      return await solicitar(this.exigirVigente);
    } catch (error) {
      const conflictoLocal = error instanceof ApiError && error.code === errorCode.conflict;
      this.incierta = !conflictoLocal && !(error instanceof RechazoDefinitivoMedia);
      throw error;
    }
  }

  async confirmar<T>(mutar: () => Promise<T>): Promise<T> {
    this.etapa = 'commit';
    this.exigirVigente();
    try {
      return await mutar();
    } catch (error) {
      this.incierta = !(error instanceof ApiError);
      throw error;
    }
  }

  async salir(): Promise<void> {
    const { lock, properties, operacion, logger, now } = this.contexto;
    const meta = {
      id: lock.id,
      fase: this.fase,
      etapa: this.etapa,
      operacion,
      claves: this.claves,
    };
    if (this.fase === 'media' && (this.incierta || this.vencido || now() >= lock.lockExpiresAtMs)) {
      logger.warn('property_transition_reconciliation_required', {
        ...meta,
        motivo: this.incierta ? 'incierto' : 'vencido',
      });
      return;
    }
    try {
      if (await properties.releaseTransitionLock(lock.id, lock.lockToken)) return;
      logger.warn('property_transition_reconciliation_required', {
        ...meta,
        motivo: 'release_rechazado',
      });
    } catch (error) {
      logger.error('property_transition_reconciliation_required', error, {
        ...meta,
        motivo: 'release_fallido',
      });
    }
  }
}

export async function conLeaseDeTransicion<T>(
  contexto: ContextoLease,
  trabajo: (lease: Omit<LeaseTransicion, 'salir'>) => Promise<T>,
): Promise<T> {
  const lease = new LeaseTransicion(contexto);
  let resultado: T;
  try {
    resultado = await trabajo(lease);
  } catch (error) {
    await lease.salir();
    throw error;
  }
  await lease.salir();
  return resultado;
}
