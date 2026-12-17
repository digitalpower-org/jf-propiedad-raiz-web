import { z } from 'zod';
import { ApiError, errorCode } from '../../../domain/errors/api-error';
import type { ClavesMedia } from '../../ports/media-storage';

const derivado = z.object({ clave: z.string().regex(/^(?!\.)[A-Za-z0-9._~-]+$/) });
const lista = z.array(z.object({ derivados: z.array(derivado).nonempty() })).optional();
const manifiesto = z.object({ fotos: lista, panoramas: lista });

export class ManifiestoMediaInvalido extends ApiError {
  constructor() {
    super(errorCode.internal, 'El manifiesto de medios del inmueble no es válido');
  }
}

export function clavesDeMedia(property: unknown): ClavesMedia {
  const parsed = manifiesto.safeParse(property);
  if (!parsed.success) throw new ManifiestoMediaInvalido();
  const { fotos, panoramas } = parsed.data;
  return {
    foto: (fotos ?? []).flatMap((f) => f.derivados.map((d) => d.clave)),
    panorama: (panoramas ?? []).flatMap((p) => p.derivados.map((d) => d.clave)),
  };
}
