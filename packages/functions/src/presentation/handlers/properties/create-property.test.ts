import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

import type { CrearPropertyUseCase } from '../../../application/use-cases/properties/crear-property';
import type { CrearPropertyInputDto } from '../../../application/ports/properties-repository';
import { makeCreatePropertyHandler } from './create-property';
import type { AsyncHandler } from '../types';
import type { Request, Response } from 'express';

function makeRes() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
    locals: {},
  } as unknown as Response;
}

function makeReq(body: unknown) {
  return {
    body,
    params: {},
    query: {},
    headers: {},
    header: vi.fn(),
  } as unknown as Request;
}

const next = vi.fn();

const validBody = {
  operacion: 'VENTA',
  tipo: 'CASA',
  titulo: { es: 'Casa en venta' },
  precio: 150000000,
  departamento: 'Antioquia',
  municipio: 'Medellín',
};

describe('makeCreatePropertyHandler', () => {
  beforeEach(() => {
    next.mockClear();
  });

  it('responde 201 con la propiedad creada y mensaje de éxito', async () => {
    const useCase = {
      execute: async () => ({ property: { codigo: 'JF-0001' } }),
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq(validBody);

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: { codigo: 'JF-0001' },
      message: 'Inmueble creado',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('pasa el error a next cuando el use case falla', async () => {
    const useCase = {
      execute: async () => {
        throw new Error('error_creando');
      },
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq(validBody);

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.status).not.toHaveBeenCalled();
  });

  it('acepta fotos, videos y panoramas en el body de creación', async () => {
    const received: unknown[] = [];
    const useCase = {
      execute: async (cmd: { input: unknown }) => {
        received.push(cmd);
        return { property: { codigo: 'JF-0001' } };
      },
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      fotos: [
        {
          derivados: [
            { clave: 'abc-123-320.webp', ancho: 320, alto: 240 },
            { clave: 'abc-123-640.webp', ancho: 640, alto: 480 },
          ],
        },
      ],
      videos: ['https://youtu.be/abc123'],
      panoramas: [
        {
          derivados: [{ clave: 'pqr-456-2048.webp', ancho: 2048, alto: 1024 }],
        },
      ],
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(received).toHaveLength(1);
    expect(received[0]).toEqual({
      input: {
        ...validBody,
        fotos: [
          {
            derivados: [
              { clave: 'abc-123-320.webp', ancho: 320, alto: 240 },
              { clave: 'abc-123-640.webp', ancho: 640, alto: 480 },
            ],
          },
        ],
        videos: ['https://youtu.be/abc123'],
        panoramas: [
          {
            derivados: [{ clave: 'pqr-456-2048.webp', ancho: 2048, alto: 1024 }],
          },
        ],
      },
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(next).not.toHaveBeenCalled();
  });

  it('rechaza fotos sin derivados', async () => {
    const useCase = {
      execute: async () => ({ property: { codigo: 'JF-0001' } }),
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      fotos: [{ derivados: [] }],
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.status).not.toHaveBeenCalled();
  });

  it('acepta titulo con en y autoTranslate', async () => {
    const received: unknown[] = [];
    const useCase = {
      execute: async (cmd: { input: CrearPropertyInputDto }) => {
        received.push(cmd);
        return { property: { codigo: 'JF-0001' } };
      },
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      titulo: { es: 'Casa en venta', en: 'House for sale', autoTranslate: false },
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(received).toHaveLength(1);
    expect((received[0] as { input: CrearPropertyInputDto }).input.titulo).toEqual({
      es: 'Casa en venta',
      en: 'House for sale',
      autoTranslate: false,
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(next).not.toHaveBeenCalled();
  });

  it('acepta descripcion vacia con autoTranslate', async () => {
    const received: unknown[] = [];
    const useCase = {
      execute: async (cmd: { input: CrearPropertyInputDto }) => {
        received.push(cmd);
        return { property: { codigo: 'JF-0001' } };
      },
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      descripcion: { es: '', autoTranslate: true },
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(received).toHaveLength(1);
    expect((received[0] as { input: CrearPropertyInputDto }).input.descripcion).toEqual({
      es: '',
      autoTranslate: true,
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(next).not.toHaveBeenCalled();
  });

  it('rechaza enPendiente en titulo con 422', async () => {
    const useCase = {
      execute: async () => ({ property: { codigo: 'JF-0001' } }),
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      titulo: { es: 'Casa en venta', enPendiente: true },
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.status).not.toHaveBeenCalled();
  });

  it('rechaza enPendiente en descripcion con 422', async () => {
    const useCase = {
      execute: async () => ({ property: { codigo: 'JF-0001' } }),
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      descripcion: { es: 'Descripción', enPendiente: true },
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.status).not.toHaveBeenCalled();
  });

  it('incluye requestId en el command cuando existe en res.locals', async () => {
    const received: unknown[] = [];
    const useCase = {
      execute: async (cmd: { input: CrearPropertyInputDto; requestId?: string }) => {
        received.push(cmd);
        return { property: { codigo: 'JF-0001' } };
      },
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    res.locals.requestId = 'req-123';
    const req = makeReq(validBody);

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(received).toHaveLength(1);
    expect((received[0] as { requestId?: string }).requestId).toBe('req-123');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(next).not.toHaveBeenCalled();
  });

  it('acepta acabados con autoTranslate', async () => {
    const received: unknown[] = [];
    const useCase = {
      execute: async (cmd: { input: CrearPropertyInputDto }) => {
        received.push(cmd);
        return { property: { codigo: 'JF-0001' } };
      },
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      acabados: { es: 'Acabados de lujo', autoTranslate: true },
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(received).toHaveLength(1);
    expect((received[0] as { input: CrearPropertyInputDto }).input.acabados).toEqual({
      es: 'Acabados de lujo',
      autoTranslate: true,
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(next).not.toHaveBeenCalled();
  });

  it('acepta puntosInteres con etiqueta traducible', async () => {
    const received: unknown[] = [];
    const useCase = {
      execute: async (cmd: { input: CrearPropertyInputDto }) => {
        received.push(cmd);
        return { property: { codigo: 'JF-0001' } };
      },
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      puntosInteres: [
        { categoria: 'EDUCACION', etiqueta: { es: 'Colegio cercano', autoTranslate: true } },
        { etiqueta: { es: 'Parque personalizado', en: 'Custom park' } },
      ],
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(received).toHaveLength(1);
    expect((received[0] as { input: CrearPropertyInputDto }).input.puntosInteres).toEqual([
      { categoria: 'EDUCACION', etiqueta: { es: 'Colegio cercano', autoTranslate: true } },
      { etiqueta: { es: 'Parque personalizado', en: 'Custom park' } },
    ]);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(next).not.toHaveBeenCalled();
  });

  it('acepta proyecto.etapa con autoTranslate', async () => {
    const received: unknown[] = [];
    const useCase = {
      execute: async (cmd: { input: CrearPropertyInputDto }) => {
        received.push(cmd);
        return { property: { codigo: 'JF-0001' } };
      },
    } as unknown as CrearPropertyUseCase;
    const handler = makeCreatePropertyHandler(useCase);
    const res = makeRes();
    const req = makeReq({
      ...validBody,
      proyecto: { etapa: { es: 'En construcción', autoTranslate: true } },
    });

    await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

    expect(received).toHaveLength(1);
    expect((received[0] as { input: CrearPropertyInputDto }).input.proyecto?.etapa).toEqual({
      es: 'En construcción',
      autoTranslate: true,
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(next).not.toHaveBeenCalled();
  });

  describe('validación de videos (máximo 2)', () => {
    it('acepta 2 videos', async () => {
      const received: unknown[] = [];
      const useCase = {
        execute: async (cmd: { input: CrearPropertyInputDto }) => {
          received.push(cmd);
          return { property: { codigo: 'JF-0001' } };
        },
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        videos: ['https://youtu.be/video1', 'https://youtu.be/video2'],
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(received).toHaveLength(1);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(next).not.toHaveBeenCalled();
    });

    it('rechaza 3 videos con 422', async () => {
      const useCase = {
        execute: async () => ({ property: { codigo: 'JF-0001' } }),
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        videos: ['https://youtu.be/video1', 'https://youtu.be/video2', 'https://youtu.be/video3'],
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(res.status).not.toHaveBeenCalled();
    });
  });

  describe('validación de fechaEntregaEstimada (formato AAAA-MM)', () => {
    it('acepta formato válido AAAA-MM', async () => {
      const received: unknown[] = [];
      const useCase = {
        execute: async (cmd: { input: CrearPropertyInputDto }) => {
          received.push(cmd);
          return { property: { codigo: 'JF-0001' } };
        },
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        proyecto: { fechaEntregaEstimada: '2025-12' },
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(received).toHaveLength(1);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(next).not.toHaveBeenCalled();
    });

    it('rechaza formato inválido (solo año) con 422', async () => {
      const useCase = {
        execute: async () => ({ property: { codigo: 'JF-0001' } }),
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        proyecto: { fechaEntregaEstimada: '2025' },
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(res.status).not.toHaveBeenCalled();
    });

    it('rechaza formato inválido (AAAA-MM-DD) con 422', async () => {
      const useCase = {
        execute: async () => ({ property: { codigo: 'JF-0001' } }),
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        proyecto: { fechaEntregaEstimada: '2025-12-31' },
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(res.status).not.toHaveBeenCalled();
    });

    it('rechaza formato inválido (MM-AAAA) con 422', async () => {
      const useCase = {
        execute: async () => ({ property: { codigo: 'JF-0001' } }),
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        proyecto: { fechaEntregaEstimada: '12-2025' },
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(res.status).not.toHaveBeenCalled();
    });
  });

  describe('validación de amenidades (enum cerrado)', () => {
    it('acepta amenidades válidas (PISCINA, CANCHA, GIMNASIO)', async () => {
      const received: unknown[] = [];
      const useCase = {
        execute: async (cmd: { input: CrearPropertyInputDto }) => {
          received.push(cmd);
          return { property: { codigo: 'JF-0001' } };
        },
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        amenidades: ['PISCINA', 'CANCHA', 'GIMNASIO'],
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(received).toHaveLength(1);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(next).not.toHaveBeenCalled();
    });

    it('rechaza amenidad desconocida con 422', async () => {
      const useCase = {
        execute: async () => ({ property: { codigo: 'JF-0001' } }),
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        amenidades: ['PISCINA', 'SPA'],
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(res.status).not.toHaveBeenCalled();
    });
  });

  describe('predial y administración: pesos enteros (AC4.1.12)', () => {
    const crear = async (extra: Record<string, unknown>) => {
      const received: unknown[] = [];
      const useCase = {
        execute: async (cmd: { input: CrearPropertyInputDto }) => {
          received.push(cmd.input);
          return { property: { codigo: 'JF-0001' } };
        },
      } as unknown as CrearPropertyUseCase;
      const res = makeRes();
      await (makeCreatePropertyHandler(useCase) as AsyncHandler)(
        makeReq({ ...validBody, ...extra }),
        res,
        next as unknown as Parameters<AsyncHandler>[2],
      );
      return { received, res };
    };

    it('acepta enteros no negativos', async () => {
      const { received, res } = await crear({ predial: 2500000, administracion: 0 });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(received[0]).toMatchObject({ predial: 2500000, administracion: 0 });
    });

    it.each([
      ['texto', { administracion: 'hola' }],
      ['cifra como texto', { predial: '2500000' }],
      ['decimal', { administracion: 350000.5 }],
      ['negativo', { predial: -1 }],
    ])('rechaza %s con 422', async (_caso, extra) => {
      const { received, res } = await crear(extra);
      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(res.status).not.toHaveBeenCalled();
      expect(received).toHaveLength(0);
    });
  });

  describe('videos y panorámicas: límites con mensaje en español (AC4.3.2, AC4.3.4, AC4.3.5)', () => {
    const crear = async (extra: Record<string, unknown>) => {
      const useCase = {
        execute: async () => ({ property: { codigo: 'JF-0001' } }),
      } as unknown as CrearPropertyUseCase;
      const res = makeRes();
      await (makeCreatePropertyHandler(useCase) as AsyncHandler)(
        makeReq({ ...validBody, ...extra }),
        res,
        next as unknown as Parameters<AsyncHandler>[2],
      );
      return res;
    };
    const panorama = (ancho: number, alto: number) => ({
      derivados: [{ clave: `p-${ancho}.webp`, ancho, alto }],
    });
    const mensajes = () => {
      const llamadas = next.mock.calls;
      const error: unknown = llamadas[llamadas.length - 1]?.[0];
      return error instanceof ZodError ? error.issues.map((i) => i.message) : [];
    };

    it('una cuarta panorámica responde 422 con mensaje en español', async () => {
      const res = await crear({ panoramas: [1, 2, 3, 4].map(() => panorama(2048, 1024)) });
      expect(res.status).not.toHaveBeenCalled();
      expect(mensajes()).toContain('Como máximo 3 panorámicas 360°.');
    });

    it('una panorámica que no es 2:1 responde 422 con mensaje en español', async () => {
      await crear({ panoramas: [panorama(2048, 1536)] });
      expect(mensajes()).toContain(
        'Cada derivado de una panorámica debe tener proporción 2:1 ±1 %',
      );
    });

    it('un tercer video responde 422 con mensaje en español', async () => {
      await crear({
        videos: ['https://youtu.be/a', 'https://youtu.be/b', 'https://youtu.be/c'],
      });
      expect(mensajes()).toContain('Como máximo 2 videos de YouTube.');
    });
  });

  describe('validación de puntosInteres.categoria (enum cerrado)', () => {
    it('acepta categorías válidas', async () => {
      const received: unknown[] = [];
      const useCase = {
        execute: async (cmd: { input: CrearPropertyInputDto }) => {
          received.push(cmd);
          return { property: { codigo: 'JF-0001' } };
        },
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        puntosInteres: [
          { categoria: 'EDUCACION', etiqueta: { es: 'Colegio' } },
          { categoria: 'SALUD', etiqueta: { es: 'Hospital' } },
          { categoria: 'TRANSPORTE_PUBLICO', etiqueta: { es: 'Metro' } },
          { categoria: 'AEROPUERTO', etiqueta: { es: 'Aeropuerto JMC' } },
          { categoria: 'NATURALEZA', etiqueta: { es: 'Embalse' } },
          { categoria: 'DEPORTE_RECREACION', etiqueta: { es: 'Cancha' } },
        ],
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(received).toHaveLength(1);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(next).not.toHaveBeenCalled();
    });

    it.each(['PARQUE', 'GIMNASIO'])('rechaza la categoría %s con 422', async (categoria) => {
      const useCase = {
        execute: async () => ({ property: { codigo: 'JF-0001' } }),
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        // GIMNASIO se retiró: ahora es DEPORTE_RECREACION (AC2.4.4).
        puntosInteres: [{ categoria, etiqueta: { es: 'Parque' } }],
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(res.status).not.toHaveBeenCalled();
    });

    it('acepta punto de interés personalizado sin categoría', async () => {
      const received: unknown[] = [];
      const useCase = {
        execute: async (cmd: { input: CrearPropertyInputDto }) => {
          received.push(cmd);
          return { property: { codigo: 'JF-0001' } };
        },
      } as unknown as CrearPropertyUseCase;
      const handler = makeCreatePropertyHandler(useCase);
      const res = makeRes();
      const req = makeReq({
        ...validBody,
        puntosInteres: [{ etiqueta: { es: 'Mi lugar favorito' } }],
      });

      await (handler as AsyncHandler)(req, res, next as unknown as Parameters<AsyncHandler>[2]);

      expect(received).toHaveLength(1);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(next).not.toHaveBeenCalled();
    });
  });
});
