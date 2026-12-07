import { z } from 'zod';

/**
 * Foto con sus derivados WebP, tal como la devuelve `POST /api/v1/media/confirm` (US1.9).
 * La usan los integrantes de Nosotros (AC4.5.2); mismas reglas que las fotos de servicios.
 */
export const fotoSchema = z
  .object({
    derivados: z
      .array(
        z
          .object({
            clave: z.string().min(1),
            ancho: z.number().int().positive(),
            alto: z.number().int().positive(),
          })
          .strict(),
      )
      .nonempty(),
  })
  .strict();
