import { getAuth } from 'firebase-admin/auth';
import type { App } from 'firebase-admin/app';

import type { ApplicationPorts } from '../application/ports';
import { createFirestoreAuthorizedUsersRepository } from './auth/authorized-users-repository';
import type { ServerConfig } from './config/server-config';
import { config } from './config/server-config';
import { createSecretComparator } from './crypto/secret-comparator';
import { getAdminApp } from './firebase/admin-app';
import { createFirestore } from './firebase/firestore';
import { createFirebaseIdentityVerifier } from './firebase/identity-verifier';
import { createCloudLogger } from './logging/cloud-logger';
import { createRevalidationClient } from './revalidation/revalidation-client';
import { createFakeTranslator } from './translation/fake-translator';
import { createGoogleCloudTranslator } from './translation/google-cloud-translator';
import { createFirestorePropertiesRepository } from './properties/firestore-properties-repository';
import { createFirestoreServicesRepository } from './services/firestore-services-repository';
import { createFirestoreAboutRepository } from './about/firestore-about-repository';
import {
  createFirestoreAliadosRepository,
  createFirestoreLegalesRepository,
} from './paginas/firestore-paginas-repository';
import { createR2MediaStorage } from './media/r2-media-storage';
import { createSharpImageProcessor } from './media/sharp-image-processor';
import { ResendEmailSender } from './email/resend-email-sender';
import { ResendWebhookVerifier } from './email/resend-webhook-verifier';
import { createFirestoreRateLimiter } from './rate-limiter/firestore-rate-limiter';
import { createFirestoreConsignmentEmailNotificationRepository } from './consignments/firestore-consignment-email-notification-repository';
import { YouTubeOEmbedValidator } from './video/youtube-oembed-validator';

export interface Infrastructure extends ApplicationPorts {
  readonly config: ServerConfig;
}

/** Composition root: conoce todas las implementaciones y construye la infraestructura. */
export function createInfrastructure(overrides: Partial<Infrastructure> = {}): Infrastructure {
  const configValue = overrides.config ?? config;
  const logger = overrides.logger ?? createCloudLogger();

  let adminApp: App | undefined;
  const requireAdminApp = (): App => {
    if (adminApp === undefined) adminApp = getAdminApp(configValue);
    return adminApp;
  };

  return {
    config: configValue,
    logger,
    translator:
      overrides.translator ??
      (configValue.useFakeTranslator ? createFakeTranslator() : createGoogleCloudTranslator()),
    revalidationGateway:
      overrides.revalidationGateway ??
      createRevalidationClient({
        bffUrl: configValue.bffUrl,
        internalKey: configValue.internalKey,
        logger,
      }),
    identityVerifier:
      overrides.identityVerifier ?? createFirebaseIdentityVerifier(getAuth(requireAdminApp())),
    authorizedUsers:
      overrides.authorizedUsers ??
      createFirestoreAuthorizedUsersRepository(createFirestore(requireAdminApp())),
    secretComparator: overrides.secretComparator ?? createSecretComparator(),
    properties:
      overrides.properties ??
      createFirestorePropertiesRepository(createFirestore(requireAdminApp())),
    services:
      overrides.services ?? createFirestoreServicesRepository(createFirestore(requireAdminApp())),
    about: overrides.about ?? createFirestoreAboutRepository(createFirestore(requireAdminApp())),
    legales:
      overrides.legales ?? createFirestoreLegalesRepository(createFirestore(requireAdminApp())),
    aliados:
      overrides.aliados ?? createFirestoreAliadosRepository(createFirestore(requireAdminApp())),
    imageProcessor: overrides.imageProcessor ?? createSharpImageProcessor(),
    mediaStorage: overrides.mediaStorage ?? createR2MediaStorage(createSharpImageProcessor()),
    emailSender:
      overrides.emailSender ??
      new ResendEmailSender(configValue.resendApiKey, configValue.resendFromEmail),
    deliveryWebhookVerifier:
      overrides.deliveryWebhookVerifier ??
      new ResendWebhookVerifier(configValue.resendApiKey, configValue.resendWebhookSecret),
    consignmentEmailNotificationRepository:
      overrides.consignmentEmailNotificationRepository ??
      createFirestoreConsignmentEmailNotificationRepository(createFirestore(requireAdminApp())),
    rateLimiter:
      overrides.rateLimiter ?? createFirestoreRateLimiter(createFirestore(requireAdminApp())),
    videoValidator: overrides.videoValidator ?? new YouTubeOEmbedValidator(logger),
  };
}
