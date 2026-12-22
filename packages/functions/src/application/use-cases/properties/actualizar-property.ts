import type { UseCase } from '../../use-case';
import type { Logger } from '../../ports/logger';
import type { ClavesMedia, MediaStorage } from '../../ports/media-storage';
import type { PropertiesRepository } from '../../ports/properties-repository';
import type { PropertyDto } from '../../ports/properties-repository';
import type { VideoValidator } from '../../ports/video-validator';
import type {
  ActualizarPropertyResult,
  ActualizarPropertyInputDto,
} from '../../ports/properties-repository';
import { RevalidateContent } from '../../revalidation/revalidate-content';
import type { TranslationService } from '../../translation/translation-service';
import { translatePropertyFields } from '../../translation/property-translations';
import { validatePropertyCompleteness } from '../../validators/property-completeness';
import { ApiError } from '../../../domain/errors/api-error';
import { errorCode } from '../../../domain/errors/errorCatalog';
import { asegurarCondicionCompatible } from '../../../domain/value-objects/condicion';
import { clavesDeMedia, ManifiestoMediaInvalido } from './media-claves';

export interface ActualizarPropertyCommand {
  readonly idOrSlug: string;
  readonly input: ActualizarPropertyInputDto;
  readonly expectedUpdatedAt?: string;
  readonly requestId?: string;
}

/**
 * Un inmueble `ACTIVE` no puede quedar incompleto al guardar (AC4.1.6, AC1.7.3). El repositorio
 * entrega la fusión de ese intento después de comprobar la versión y el bloqueo.
 */
function asegurarQueSigueCompleto(property: PropertyDto): undefined {
  if (property.status !== 'ACTIVE') return;
  const completeness = validatePropertyCompleteness(property);
  if (!completeness.isComplete) {
    throw new ApiError(
      errorCode.validationError,
      'Campos obligatorios para mantenerlo activo',
      completeness.missingFields,
    );
  }
}

/**
 * Reglas que se comprueban sobre la fusión de cada intento: la condición debe caber en la
 * operación resultante (cambiar solo una de las dos también se valida) y un `ACTIVE` sigue completo.
 */
function validarCandidato(property: PropertyDto): undefined {
  asegurarCondicionCompatible(property);
  return asegurarQueSigueCompleto(property);
}

function clavesRetiradas(anteriores: ClavesMedia, siguientes: ClavesMedia): ClavesMedia {
  const retiradasDe = (recurso: keyof ClavesMedia): readonly string[] => {
    const vigentes = new Set(siguientes[recurso]);
    return [...new Set(anteriores[recurso])].filter((clave) => !vigentes.has(clave));
  };
  return { foto: retiradasDe('foto'), panorama: retiradasDe('panorama') };
}

/**
 * US1.7 / US4.1 — Actualizar un inmueble (edición del admin).
 * Control de concurrencia optimista por `updatedAt` (409 si está desactualizado).
 * Traduce campos traducibles antes de guardar y dispara revalidación (US0.3).
 * Guardar no cambia el `status` (AC4.1.6): activar es una acción aparte (`ActivarPropertyUseCase`).
 * Un inmueble `ACTIVE` debe seguir completo: si el cambio lo deja incompleto responde 422 con los
 * campos faltantes y no se escribe nada (AC1.7.3).
 */
export class ActualizarPropertyUseCase implements UseCase<
  ActualizarPropertyCommand,
  ActualizarPropertyResult
> {
  constructor(
    private readonly properties: PropertiesRepository,
    private readonly revalidateContent: RevalidateContent,
    private readonly videoValidator: VideoValidator,
    private readonly logger: Logger,
    private readonly translationService: TranslationService,
    private readonly mediaStorage: Pick<MediaStorage, 'deleteDerivados'>,
  ) {}

  async execute(command: ActualizarPropertyCommand): Promise<ActualizarPropertyResult> {
    if (command.input.videos) {
      for (const videoUrl of command.input.videos) {
        await this.videoValidator.validate(videoUrl);
      }
    }

    let translatedInput = command.input;
    const encontrado = await this.properties.findByIdOrSlug(command.idOrSlug, false, true);
    if (encontrado) {
      translatedInput = await translatePropertyFields(
        command.input,
        encontrado.property,
        { translationService: this.translationService, logger: this.logger },
        command.requestId,
      );
    }

    const cambiaMedia =
      translatedInput.fotos !== undefined || translatedInput.panoramas !== undefined;
    const clavesAnteriores =
      encontrado && cambiaMedia ? this.clavesValidas(encontrado.property) : undefined;

    const resultado = await this.properties.update(command.idOrSlug, translatedInput, {
      ...(command.expectedUpdatedAt !== undefined && {
        expectedUpdatedAt: command.expectedUpdatedAt,
      }),
      validateCandidate: validarCandidato,
    });

    if (clavesAnteriores) {
      const siguientes = this.clavesValidas(resultado.property);
      if (siguientes) {
        const retiradas = clavesRetiradas(clavesAnteriores, siguientes);
        await this.purgarDerivados(retiradas, resultado.property.id);
      }
    }

    await this.revalidateContent.revalidate('propiedades');

    this.logger.info('property_updated', {
      idOrSlug: command.idOrSlug,
      requestId: command.requestId,
    });

    return resultado;
  }

  private clavesValidas(property: PropertyDto): ClavesMedia | undefined {
    try {
      return clavesDeMedia(property);
    } catch (error) {
      if (!(error instanceof ManifiestoMediaInvalido)) throw error;
      this.logger.warn('property_update_invalid_manifest', { id: property.id });
      return undefined;
    }
  }

  private async purgarDerivados(retiradas: ClavesMedia, id: string): Promise<void> {
    for (const recurso of ['foto', 'panorama'] as const) {
      const claves = retiradas[recurso];
      if (claves.length === 0) continue;
      try {
        await this.mediaStorage.deleteDerivados(claves, recurso);
      } catch (error) {
        this.logger.error('property_update_media_cleanup_failed', error, { id, recurso, claves });
      }
    }
  }
}
