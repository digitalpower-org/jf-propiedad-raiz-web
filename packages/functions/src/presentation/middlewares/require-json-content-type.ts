import type { RequestHandler } from 'express';

import { errorCode } from '../../domain/errors/errorCatalog';
import { ApiError } from '../../domain/errors/api-error';

const METODOS_CON_BODY = new Set(['POST', 'PUT', 'PATCH']);

/**
 * Rechaza cuerpos que no declaren `Content-Type: application/json`.
 * Solo aplica a métodos con body y cuando la petición trae contenido:
 * las rutas POST sin body (activar/ocultar) y GET/HEAD/DELETE pasan.
 */
export const requireJsonContentType: RequestHandler = (req, _res, next) => {
  const traeBody =
    req.headers['transfer-encoding'] !== undefined ||
    Number(req.headers['content-length'] ?? '0') > 0;
  if (METODOS_CON_BODY.has(req.method) && traeBody && !req.is('application/json')) {
    next(new ApiError(errorCode.unsupportedMediaType, 'Content-Type no soportado'));
    return;
  }
  next();
};
