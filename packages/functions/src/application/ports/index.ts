import type { AuthorizedUsersRepository } from './authorized-users-repository';
import type { ConsignmentEmailNotificationRepository } from './consignment-email-notification-repository';
import type { DeliveryWebhookVerifier } from './delivery-webhook-verifier';
import type { EmailSender } from './email-sender';
import type { IdentityVerifier } from './identity-verifier';
import type { ImageProcessor } from './image-processor';
import type { Logger } from './logger';
import type { MediaStorageConArchivo, MediaStorageConRestauracion } from './media-storage';
import type { PropertiesRepository, PropertyTransitionRepository } from './properties-repository';
import type { RateLimiter } from './rate-limiter';
import type { RevalidationGateway } from './revalidation-gateway';
import type { SecretComparator } from './secret-comparator';
import type { ServiciosRepository } from './services-repository';
import type { AboutRepository } from './about-repository';
import type { AliadosRepository, LegalesRepository } from './paginas-repository';
import type { Translator } from './translator';
import type { VideoValidator } from './video-validator';

export type { AuthorizedUser, AuthorizedUsersRepository } from './authorized-users-repository';
export type { ConsignmentEmailNotificationRepository } from './consignment-email-notification-repository';
export type { DeliveryWebhookVerifier } from './delivery-webhook-verifier';
export type { EmailSender } from './email-sender';
export type { IdentityVerifier, VerifiedToken } from './identity-verifier';
export type { ImageProcessor } from './image-processor';
export type { Logger } from './logger';
export type {
  MediaStorage,
  MediaStorageConArchivo,
  MediaStorageConRestauracion,
} from './media-storage';
export type { PropertiesRepository } from './properties-repository';
export type { RateLimiter } from './rate-limiter';
export type {
  RevalidateRequest,
  RevalidateResponse,
  RevalidationGateway,
  RevalidationResult,
} from './revalidation-gateway';
export type { SecretComparator } from './secret-comparator';
export type { ServiciosRepository } from './services-repository';
export type { AboutRepository } from './about-repository';
export type { AliadosRepository, LegalesRepository } from './paginas-repository';
export type {
  TranslateResult,
  TranslationInput,
  TranslationOutput,
  Translator,
  TranslatorConfig,
} from './translator';
export type { VideoValidator } from './video-validator';

/** Agregado de puertos que consume `buildUseCases`. */
export interface ApplicationPorts {
  readonly logger: Logger;
  readonly translator: Translator;
  readonly revalidationGateway: RevalidationGateway;
  readonly identityVerifier: IdentityVerifier;
  readonly authorizedUsers: AuthorizedUsersRepository;
  readonly secretComparator: SecretComparator;
  readonly properties: PropertiesRepository & PropertyTransitionRepository;
  readonly services: ServiciosRepository;
  readonly about: AboutRepository;
  readonly legales: LegalesRepository;
  readonly aliados: AliadosRepository;
  readonly mediaStorage: MediaStorageConArchivo & MediaStorageConRestauracion;
  readonly imageProcessor: ImageProcessor;
  readonly emailSender: EmailSender;
  readonly consignmentEmailNotificationRepository: ConsignmentEmailNotificationRepository;
  readonly deliveryWebhookVerifier: DeliveryWebhookVerifier;
  readonly rateLimiter: RateLimiter;
  readonly videoValidator: VideoValidator;
}
