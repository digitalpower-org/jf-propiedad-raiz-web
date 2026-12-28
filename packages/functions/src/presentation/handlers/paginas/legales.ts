import { z } from 'zod';

import { DOCUMENTOS_LEGALES } from '../../../application/ports/paginas-repository';
import type {
  ActualizarLegalUseCase,
  ObtenerLegalUseCase,
} from '../../../application/use-cases/paginas/legales';
import { ApiError } from '../../../domain/errors/api-error';
import { errorCode } from '../../../domain/errors/errorCatalog';
import { writeSuccess } from '../../protocol';
import {
  clearableTranslatableInputSchema,
  translatableInputSchema,
} from '../../schemas/translatable';
import type { AsyncHandler } from '../types';

const paramsSchema = z.object({ documento: z.enum(DOCUMENTOS_LEGALES) });

const bodySchema = z
  .object({
    introduccion: translatableInputSchema,
    secciones: z
      .array(
        z
          .object({
            id: z.string().min(1),
            titulo: clearableTranslatableInputSchema,
            cuerpo: translatableInputSchema,
          })
          .strict(),
      )
      .nonempty()
      .max(60),
    borrador: z.boolean(),
    updatedAt: z.string().min(1).nullable(),
  })
  .strict();

/** GET /api/v1/legal/{documento} — lectura pública; 404 si el texto no se ha editado. */
export const makeGetLegalHandler =
  (useCase: ObtenerLegalUseCase): AsyncHandler =>
  async (req, res, next) => {
    try {
      const { documento } = paramsSchema.parse(req.params);
      const texto = await useCase.execute(documento);
      if (!texto) throw new ApiError(errorCode.notFound, 'Texto legal sin editar');
      writeSuccess(res, texto, 'Texto legal');
    } catch (error) {
      next(error);
    }
  };

/** PUT /api/v1/legal/{documento} — guarda el texto (sesión de admin, 409 si cambió). */
export const makeUpdateLegalHandler =
  (useCase: ActualizarLegalUseCase): AsyncHandler =>
  async (req, res, next) => {
    try {
      const { documento } = paramsSchema.parse(req.params);
      const { updatedAt, ...contenido } = bodySchema.parse(req.body);
      const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
      const texto = await useCase.execute({
        documento,
        ...contenido,
        expectedUpdatedAt: updatedAt,
        requestId,
      });
      writeSuccess(res, texto, 'Texto legal actualizado');
    } catch (error) {
      next(error);
    }
  };
