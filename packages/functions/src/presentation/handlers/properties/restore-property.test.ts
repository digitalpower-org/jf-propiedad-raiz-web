import { describe, expect, it, vi } from 'vitest';

import type { RestaurarPropertyUseCase } from '../../../application/use-cases/properties/restaurar-property';
import { makeRestorePropertyHandler } from './restore-property';
import type { AsyncHandler } from '../types';
import type { Request, Response, NextFunction } from 'express';

function makeRes() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
    locals: {},
  } as unknown as Response;
}

function makeReq(params: unknown) {
  return {
    body: {},
    params,
    query: {},
    headers: {},
    header: vi.fn(),
  } as unknown as Request;
}

const next = vi.fn() as unknown as NextFunction;

describe('makeRestorePropertyHandler', () => {
  it('responde 200 con la propiedad restaurada y mensaje de éxito', async () => {
    const useCase = { execute: vi.fn() } as unknown as RestaurarPropertyUseCase;
    (useCase.execute as ReturnType<typeof vi.fn>).mockResolvedValue({
      property: { codigo: 'JF-0001', status: 'HIDDEN' },
    });
    const handler = makeRestorePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({ idOrSlug: 'doc-1' });

    await (handler as AsyncHandler)(req, res, next);

    expect(useCase.execute).toHaveBeenCalledWith({ idOrSlug: 'doc-1' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: { codigo: 'JF-0001', status: 'HIDDEN' },
      message: 'Inmueble restaurado',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('pasa el error a next cuando el use case falla', async () => {
    const useCase = { execute: vi.fn() } as unknown as RestaurarPropertyUseCase;
    (useCase.execute as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('error_restaurando'));
    const handler = makeRestorePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({ idOrSlug: 'doc-1' });

    await (handler as AsyncHandler)(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.status).not.toHaveBeenCalled();
  });

  it('pasa el error de validación a next cuando idOrSlug está vacío', async () => {
    const useCase = { execute: vi.fn() } as unknown as RestaurarPropertyUseCase;
    const handler = makeRestorePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({ idOrSlug: '' });

    await (handler as AsyncHandler)(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(useCase.execute).not.toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('pasa el error de conflicto a next cuando el use case lanza conflicto', async () => {
    const useCase = { execute: vi.fn() } as unknown as RestaurarPropertyUseCase;
    const conflictError = new Error('CONFLICT');
    (useCase.execute as ReturnType<typeof vi.fn>).mockRejectedValue(conflictError);
    const handler = makeRestorePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({ idOrSlug: 'doc-1' });

    await (handler as AsyncHandler)(req, res, next);

    expect(next).toHaveBeenCalledWith(conflictError);
    expect(res.status).not.toHaveBeenCalled();
  });
});
