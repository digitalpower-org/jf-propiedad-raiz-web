import type { UseCase } from '../../use-case';
import type { Logger } from '../../ports/logger';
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

export interface ActualizarPropertyCommand {
  readonly idOrSlug: string;
  readonly input: ActualizarPropertyInputDto;
  readonly expectedUpdatedAt?: string;
  readonly requestId?: string;
}

/**
 * Un inmueble `ACTIVE` no puede quedar incompleto al guardar (AC4.1.6, AC1.7.3). El repositorio
 * fusiona el input parcial sobre el documento, así que se valida esa fusión antes de escribir.
 */
function asegurarQueSigueCompleto(existing: PropertyDto, input: ActualizarPropertyInputDto): void {
  if (existing.status !== 'ACTIVE') return;
  const completeness = validatePropertyCompleteness({ ...existing, ...input });
  if (!completeness.isComplete) {
    throw new ApiError(
      errorCode.validationError,
      'Campos obligatorios para mantenerlo activo',
      completeness.missingFields,
    );
  }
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
      const existing: PropertyDto = encontrado.property;
      asegurarQueSigueCompleto(existing, command.input);
      translatedInput = await translatePropertyFields(
        command.input,
        existing,
        { translationService: this.translationService, logger: this.logger },
        command.requestId,
      );
    }

    const resultado = await this.properties.update(
      command.idOrSlug,
      translatedInput as ActualizarPropertyInputDto,
      command.expectedUpdatedAt,
    );

    await this.revalidateContent.revalidate('propiedades');

    this.logger.info('property_updated', {
      idOrSlug: command.idOrSlug,
      requestId: command.requestId,
    });

    return resultado;
  }
}
