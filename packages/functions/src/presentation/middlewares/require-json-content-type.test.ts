import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';

import { requireJsonContentType } from './require-json-content-type';
import { errorCode } from '../../domain/errors/errorCatalog';
import type { Request, Response } from 'express';

function makeReq(method: string, contentType?: string, body = false): Request {
  const headers: Record<string, string> = {};
  if (contentType !== undefined) headers['content-type'] = contentType;
  if (body) headers['content-length'] = '5';
  return {
    method,
    headers,
    is: (type: string) => {
      if (!headers['content-type']) return false;
      return headers['content-type'] === type ? type : false;
    },
  } as unknown as Request;
}

function makeRes() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  } as unknown as Response;
}

describe('requireJsonContentType', () => {
  it('body + text/plain → next(ApiError 415)', () => {
    const next = vi.fn() as unknown as Mock;
    const res = makeRes();

    requireJsonContentType(makeReq('POST', 'text/plain', true), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(Error);
    expect((error as { code: string }).code).toBe(errorCode.unsupportedMediaType);
  });

  it('body + application/json → next()', () => {
    const next = vi.fn() as unknown as Mock;
    const res = makeRes();

    requireJsonContentType(makeReq('POST', 'application/json', true), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeUndefined();
  });

  it('sin body → next()', () => {
    const next = vi.fn() as unknown as Mock;
    const res = makeRes();

    requireJsonContentType(makeReq('POST', 'application/json', false), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeUndefined();
  });

  it('GET → next() aunque tenga content-type no JSON', () => {
    const next = vi.fn() as unknown as Mock;
    const res = makeRes();

    requireJsonContentType(makeReq('GET', 'text/plain', true), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeUndefined();
  });

  it('PUT con body y text/plain → next(ApiError 415)', () => {
    const next = vi.fn() as unknown as Mock;
    const res = makeRes();

    requireJsonContentType(makeReq('PUT', 'text/plain', true), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect((error as { code: string }).code).toBe(errorCode.unsupportedMediaType);
  });
});
