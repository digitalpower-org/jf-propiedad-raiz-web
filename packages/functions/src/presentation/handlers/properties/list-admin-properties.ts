import { z } from 'zod';

import type { ListarAdminPropertiesUseCase } from '../../../application/use-cases/properties/listar-admin-properties';
import type { EstadoPropiedad } from '@jf/shared-types';
import type { FiltrosListadoAdmin } from '../../../application/ports/properties-repository';
import { OPERACIONES } from '../../../domain/value-objects/operacion';
import { writeSuccess } from '../../protocol';
import type { AsyncHandler } from '../types';
import type { Request, Response, NextFunction } from 'express';

const operacionQuerySchema = z.preprocess(
  (valor) => {
    if (valor === undefined) return undefined;
    if (Array.isArray(valor)) return valor;
    if (typeof valor === 'string') {
      return valor
        .split(',')
        .map((parte) => parte.trim())
        .filter((parte) => parte !== '');
    }
    return valor;
  },
  z.array(z.enum(OPERACIONES)).min(1).optional(),
);

const querySchema = z.object({
  status: z.enum(['active', 'hidden', 'deleted', 'all']).default('all'),
  operacion: operacionQuerySchema,
  destacada: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

function buildFiltrosAdmin(raw: z.infer<typeof querySchema>): FiltrosListadoAdmin {
  const status: readonly EstadoPropiedad[] =
    raw.status === 'all'
      ? ['ACTIVE', 'HIDDEN']
      : raw.status === 'deleted'
        ? ['DELETED']
        : [raw.status === 'active' ? 'ACTIVE' : 'HIDDEN'];
  const operacion = raw.operacion ?? [...OPERACIONES];
  const destacada = raw.destacada === undefined ? [true, false] : [raw.destacada];

  return {
    status,
    operacion,
    destacada,
    ...(raw.cursor !== undefined ? { cursor: raw.cursor } : {}),
    ...(raw.limit !== undefined ? { limit: raw.limit } : {}),
  };
}

/** GET /api/v1/admin/properties — listado administrativo con filtros combinables. */
export const makeListAdminPropertiesHandler =
  (useCase: ListarAdminPropertiesUseCase): AsyncHandler =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const raw = querySchema.parse(req.query);
      const resultado = await useCase.execute(buildFiltrosAdmin(raw));

      writeSuccess(res, resultado, 'Listado de inmuebles (admin)');
    } catch (error) {
      next(error);
    }
  };
