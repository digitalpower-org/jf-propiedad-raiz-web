import type { VideoValidator } from '../../ports/video-validator';
import { ApiError } from '../../../domain/errors/api-error';

/**
 * Comprueba los videos en orden. Si uno falla, el detalle del error lleva su posición
 * (`videos.1`), para que el editor marque ese enlace y no el otro (AC4.3.1).
 */
export async function validarVideos(
  videos: readonly string[] | undefined,
  validator: VideoValidator,
): Promise<void> {
  for (const [i, url] of (videos ?? []).entries()) {
    try {
      await validator.validate(url);
    } catch (error) {
      if (!(error instanceof ApiError) || !Array.isArray(error.details)) throw error;
      const details = error.details.map((detalle: object) => ({
        ...detalle,
        field: `videos.${i}`,
      }));
      throw new ApiError(error.code, error.message, details);
    }
  }
}
