import type { Express } from 'express';

import { buildUseCases } from './application/buildUseCases';
import { createInfrastructure } from './infrastructure/composition';
import { appBuilder } from './presentation/appBuilder';
import { aboutCatalogo } from './seed/catalog-data';

/**
 * Arma la app HTTP con toda la infraestructura. Aquí se valida la configuración
 * (`server-config.ts`), por eso `index.ts` lo importa de forma diferida: el análisis del
 * despliegue carga `index.ts` sin los secretos y no debe fallar por eso.
 */
export function construirApp(): Express {
  const infrastructure = createInfrastructure();
  const useCases = buildUseCases(infrastructure, {
    consignmentToEmail: infrastructure.config.consignmentToEmail,
    aboutSeed: aboutCatalogo,
    consignmentNotificationTtlSeconds: infrastructure.config.consignmentNotificationTtlSeconds,
  });
  return appBuilder(useCases, {
    internalKey: infrastructure.config.internalKey,
    logger: infrastructure.logger,
    secretComparator: infrastructure.secretComparator,
  });
}
