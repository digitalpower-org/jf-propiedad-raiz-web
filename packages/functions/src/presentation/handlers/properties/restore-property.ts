import { z } from 'zod';

import type {
  RestaurarPropertyUseCase,
  RestaurarPropertyCommand,
} from '../../../application/use-cases/properties/restaurar-property';
import { writeSuccess } from '../../protocol';
import { MSG_PROPERTY_RESTORED } from '../../messages';
import type { AsyncHandler } from '../types';
import type { Request, Response, NextFunction } from 'express';

const paramsSchema = z.object({
  idOrSlug: z.string().min(1),
});

/**
 * POST /api/v1/properties/{idOrSlug}/restore — Restaurar un inmueble desde la papelera (DELETED → HIDDEN).
 * Requiere sesión de admin. Se revalida (US0.3). Devuelve el PropertyDetail restaurado.
 */
export const makeRestorePropertyHandler =
  (useCase: RestaurarPropertyUseCase): AsyncHandler =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const params = paramsSchema.parse(req.params);
      const command: RestaurarPropertyCommand = {
        idOrSlug: params.idOrSlug,
      };
      const resultado = await useCase.execute(command);

      writeSuccess(res, resultado.property, MSG_PROPERTY_RESTORED);
    } catch (error) {
      next(error);
    }
  };
