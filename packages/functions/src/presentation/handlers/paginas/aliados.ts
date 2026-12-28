import { z } from 'zod';

import type {
  ActualizarAliadosUseCase,
  ObtenerAliadosUseCase,
} from '../../../application/use-cases/paginas/aliados';
import { writeSuccess } from '../../protocol';
import { fotoSchema } from '../../schemas/foto';
import type { AsyncHandler } from '../types';

const bodySchema = z
  .object({
    empresas: z
      .array(
        z
          .object({
            id: z.string().min(1),
            nombre: z.string().trim().min(1).max(80),
            // Solo http(s): un `javascript:` guardado aquí llegaría a un enlace público.
            enlace: z
              .string()
              .url()
              .regex(/^https?:\/\//i, 'El enlace debe empezar por http:// o https://')
              .optional(),
            logo: fotoSchema.optional(),
          })
          .strict(),
      )
      .max(40),
    updatedAt: z.string().min(1).nullable(),
  })
  .strict();

/** GET /api/v1/partners — lectura pública; lista vacía si no hay ninguna. */
export const makeGetPartnersHandler =
  (useCase: ObtenerAliadosUseCase): AsyncHandler =>
  async (_req, res, next) => {
    try {
      writeSuccess(res, await useCase.execute(), 'Empresas aliadas');
    } catch (error) {
      next(error);
    }
  };

/** PUT /api/v1/partners — guarda la lista completa (sesión de admin, 409 si cambió). */
export const makeUpdatePartnersHandler =
  (useCase: ActualizarAliadosUseCase): AsyncHandler =>
  async (req, res, next) => {
    try {
      const { empresas, updatedAt } = bodySchema.parse(req.body);
      const aliados = await useCase.execute({ empresas, expectedUpdatedAt: updatedAt });
      writeSuccess(res, aliados, 'Empresas aliadas actualizadas');
    } catch (error) {
      next(error);
    }
  };
