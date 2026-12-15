import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ListarAdminPropertiesUseCase } from '../../../application/use-cases/properties/listar-admin-properties';
import { makeListAdminPropertiesHandler } from './list-admin-properties';
import type { AsyncHandler } from '../types';
import type { Request, Response, NextFunction } from 'express';

function makeRes() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
    locals: {},
  } as unknown as Response;
}

function makeReq(query: unknown) {
  return {
    body: {},
    params: {},
    query,
    headers: {},
    header: vi.fn(),
  } as unknown as Request;
}

const nextMock = vi.fn();
const next = nextMock as unknown as NextFunction;

beforeEach(() => {
  nextMock.mockClear();
});

describe('makeListAdminPropertiesHandler', () => {
  it('sin filtros aplica ambos estados, las tres operaciones y destacada ambos', async () => {
    const useCase = { execute: vi.fn() } as unknown as ListarAdminPropertiesUseCase;
    (useCase.execute as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [],
      nextCursor: undefined,
    });
    const handler = makeListAdminPropertiesHandler(useCase);
    const res = makeRes();
    const req = makeReq({});

    await (handler as AsyncHandler)(req, res, next);

    expect(useCase.execute).toHaveBeenCalledWith({
      status: ['ACTIVE', 'HIDDEN'],
      operacion: ['VENTA', 'ALQUILER', 'PROYECTO_SOBRE_PLANOS'],
      destacada: [true, false],
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: { items: [], nextCursor: undefined },
      message: 'Listado de inmuebles (admin)',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('aplica filtros explícitos y combina operaciones repetidas', async () => {
    const useCase = { execute: vi.fn() } as unknown as ListarAdminPropertiesUseCase;
    (useCase.execute as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [],
      nextCursor: undefined,
    });
    const handler = makeListAdminPropertiesHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      status: 'hidden',
      operacion: ['VENTA', 'ALQUILER'],
      destacada: 'true',
      cursor: 'abc',
      limit: '10',
    });

    await (handler as AsyncHandler)(req, res, next);

    expect(useCase.execute).toHaveBeenCalledWith({
      status: ['HIDDEN'],
      operacion: ['VENTA', 'ALQUILER'],
      destacada: [true],
      cursor: 'abc',
      limit: 10,
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(next).not.toHaveBeenCalled();
  });

  it('acepta operacion separada por comas', async () => {
    const useCase = { execute: vi.fn() } as unknown as ListarAdminPropertiesUseCase;
    (useCase.execute as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [],
      nextCursor: undefined,
    });
    const handler = makeListAdminPropertiesHandler(useCase);
    const res = makeRes();
    const req = makeReq({ status: 'active', operacion: 'VENTA,ALQUILER' });

    await (handler as AsyncHandler)(req, res, next);

    expect(useCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ status: ['ACTIVE'], operacion: ['VENTA', 'ALQUILER'] }),
    );
    expect(next).not.toHaveBeenCalled();
  });

  it('rechaza una operación inválida y no llama al use case', async () => {
    const useCase = { execute: vi.fn() } as unknown as ListarAdminPropertiesUseCase;
    const handler = makeListAdminPropertiesHandler(useCase);
    const res = makeRes();
    const req = makeReq({ operacion: 'REGALO' });

    await (handler as AsyncHandler)(req, res, next);

    expect(useCase.execute).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.status).not.toHaveBeenCalled();
  });

  it('pasa el error a next cuando el use case falla', async () => {
    const useCase = { execute: vi.fn() } as unknown as ListarAdminPropertiesUseCase;
    (useCase.execute as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('error_listando'));
    const handler = makeListAdminPropertiesHandler(useCase);
    const res = makeRes();
    const req = makeReq({});

    await (handler as AsyncHandler)(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.status).not.toHaveBeenCalled();
  });

  it('status=deleted filtra solo DELETED', async () => {
    const useCase = { execute: vi.fn() } as unknown as ListarAdminPropertiesUseCase;
    (useCase.execute as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [],
      nextCursor: undefined,
    });
    const handler = makeListAdminPropertiesHandler(useCase);
    const res = makeRes();
    const req = makeReq({ status: 'deleted' });

    await (handler as AsyncHandler)(req, res, next);

    expect(useCase.execute).toHaveBeenCalledWith(expect.objectContaining({ status: ['DELETED'] }));
    expect(next).not.toHaveBeenCalled();
  });

  it('status=all no incluye DELETED', async () => {
    const useCase = { execute: vi.fn() } as unknown as ListarAdminPropertiesUseCase;
    (useCase.execute as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [],
      nextCursor: undefined,
    });
    const handler = makeListAdminPropertiesHandler(useCase);
    const res = makeRes();
    const req = makeReq({ status: 'all' });

    await (handler as AsyncHandler)(req, res, next);

    expect(useCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ status: ['ACTIVE', 'HIDDEN'] }),
    );
    expect(next).not.toHaveBeenCalled();
  });
});
