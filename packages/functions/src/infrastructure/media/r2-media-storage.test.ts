import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NoSuchKey, NotFound } from '@aws-sdk/client-s3';

import type { ImageProcessor } from '../../application/ports/image-processor';
import type { ArchivarDerivadosRequest } from '../../application/ports/media-storage';
import type { PropertyDto } from '../../application/ports/properties-repository';
import { EliminarPropertyUseCase } from '../../application/use-cases/properties/eliminar-property';
import { NoopLogger } from '../logging/noop-logger';
import { createR2MediaStorage } from './r2-media-storage';
import { ApiError } from '../../domain/errors/api-error';
import { errorCode } from '../../domain/errors/errorCatalog';

const mockR2Storage = vi.hoisted(() => ({
  presignPut: vi.fn(),
  head: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  getRange: vi.fn(),
  copy: vi.fn(),
}));

vi.mock('../storage/r2-storage', () => ({
  r2Transicion: mockR2Storage,
  presignPut: mockR2Storage.presignPut,
  head: mockR2Storage.head,
  put: mockR2Storage.put,
  del: mockR2Storage.del,
  getRange: mockR2Storage.getRange,
  copy: mockR2Storage.copy,
}));

const mockImageProcessor = {
  validarImagen: vi.fn(),
  generarDerivados: vi.fn(),
};

describe('createR2MediaStorage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('presignPut genera una clave con prefijo pending/ y llama a r2PresignPut', async () => {
    mockR2Storage.presignPut.mockResolvedValue({
      url: 'https://bucket/pending/abc.jpg',
      key: 'pending/abc.jpg',
      expiresIn: 900,
    });

    const storage = createR2MediaStorage(mockImageProcessor as unknown as ImageProcessor);
    const resultado = await storage.presignPut('foto.jpg', 'image/jpeg');

    expect(mockR2Storage.presignPut).toHaveBeenCalledWith(
      expect.stringMatching(/^pending\/[a-f0-9-]+\.jpg$/),
      'image/jpeg',
      900,
    );
    expect(resultado.key).toMatch(/^pending\//);
    expect(resultado.expiresInSeconds).toBe(900);
  });

  it('confirmarSubida orquesta head, descarga, validación, derivados, subida y eliminación', async () => {
    mockR2Storage.head.mockResolvedValue({ contentType: 'image/jpeg', contentLength: 1000 });
    mockImageProcessor.validarImagen.mockResolvedValue({ ancho: 1000, alto: 800 });
    mockImageProcessor.generarDerivados.mockResolvedValue({
      derivados: [
        { clave: 'foto-320.webp', ancho: 320, buffer: Buffer.from('d1') },
        { clave: 'foto-640.webp', ancho: 640, buffer: Buffer.from('d2') },
      ],
    });
    mockR2Storage.getRange.mockResolvedValue({
      body: [Buffer.from('chunk')] as unknown as AsyncIterable<Uint8Array>,
    });

    const storage = createR2MediaStorage(mockImageProcessor as unknown as ImageProcessor);
    const resultado = await storage.confirmarSubida('pending/abc-123.jpg', 'foto');

    expect(mockR2Storage.head).toHaveBeenCalledWith('pending/abc-123.jpg');
    expect(mockImageProcessor.validarImagen).toHaveBeenCalled();
    expect(mockImageProcessor.generarDerivados).toHaveBeenCalled();
    expect(mockR2Storage.put).toHaveBeenCalledTimes(2);
    expect(mockR2Storage.del).toHaveBeenCalledWith('pending/abc-123.jpg');
    expect(resultado.derivados).toHaveLength(2);
  });

  it('confirmarSubida rechaza clave sin prefijo pending/ con VALIDATION_ERROR', async () => {
    const storage = createR2MediaStorage(mockImageProcessor as unknown as ImageProcessor);

    await expect(storage.confirmarSubida('otra/ruta.jpg', 'foto')).rejects.toEqual(
      expect.objectContaining({
        code: errorCode.validationError,
        message: 'Clave inválida: debe comenzar con pending/',
        details: [{ field: 'key', issue: 'La clave debe estar en pending/' }],
      }),
    );
    expect(mockR2Storage.head).not.toHaveBeenCalled();
    expect(mockImageProcessor.validarImagen).not.toHaveBeenCalled();
  });

  it('confirmarSubida limpia derivados subidos y conserva original si falla la subida de un derivado', async () => {
    mockR2Storage.head.mockResolvedValue({ contentType: 'image/jpeg', contentLength: 1000 });
    mockImageProcessor.validarImagen.mockResolvedValue({ ancho: 1000, alto: 800 });
    mockImageProcessor.generarDerivados.mockResolvedValue({
      derivados: [
        { clave: 'foto-320.webp', ancho: 320, buffer: Buffer.from('d1') },
        { clave: 'foto-640.webp', ancho: 640, buffer: Buffer.from('d2') },
      ],
    });
    mockR2Storage.getRange.mockResolvedValue({
      body: [Buffer.from('chunk')] as unknown as AsyncIterable<Uint8Array>,
    });
    // Primer put OK, segundo falla
    mockR2Storage.put
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('R2 upload failed'));

    const storage = createR2MediaStorage(mockImageProcessor as unknown as ImageProcessor);

    await expect(storage.confirmarSubida('pending/abc-123.jpg', 'foto')).rejects.toThrow(
      'R2 upload failed',
    );

    // Verificar que se intentó subir ambos
    expect(mockR2Storage.put).toHaveBeenCalledTimes(2);
    // Verificar que se limpió el primer derivado subido
    expect(mockR2Storage.del).toHaveBeenCalledWith('derivados/foto/foto-320.webp');
    // Verificar que NO se borró el original
    expect(mockR2Storage.del).not.toHaveBeenCalledWith('pending/abc-123.jpg');
  });

  it('confirmarSubida propaga error de validación de imagen (UNSUPPORTED_MEDIA, IMAGE_TOO_LARGE, etc.)', async () => {
    mockR2Storage.head.mockResolvedValue({ contentType: 'image/gif', contentLength: 1000 });
    mockImageProcessor.validarImagen.mockRejectedValue(
      new ApiError(errorCode.unsupportedMedia, 'Tipo de contenido no soportado', [
        { field: 'mimeType', issue: 'Tipo no permitido: image/gif' },
      ]),
    );
    mockR2Storage.getRange.mockResolvedValue({
      body: [Buffer.from('chunk')] as unknown as AsyncIterable<Uint8Array>,
    });

    const storage = createR2MediaStorage(mockImageProcessor as unknown as ImageProcessor);

    await expect(storage.confirmarSubida('pending/abc-123.jpg', 'foto')).rejects.toEqual(
      expect.objectContaining({
        code: errorCode.unsupportedMedia,
      }),
    );
    // No se deben haber subido derivados ni borrado el original
    expect(mockR2Storage.put).not.toHaveBeenCalled();
    expect(mockR2Storage.del).not.toHaveBeenCalled();
  });

  it('confirmarSubida lanza NOT_FOUND cuando el objeto no existe en R2', async () => {
    const notFoundError = new NotFound({
      message: 'Not Found',
      $metadata: { httpStatusCode: 404 },
    });
    mockR2Storage.head.mockRejectedValueOnce(notFoundError);

    const storage = createR2MediaStorage(mockImageProcessor as unknown as ImageProcessor);

    await expect(storage.confirmarSubida('pending/abc-123.jpg', 'foto')).rejects.toEqual(
      expect.objectContaining({ code: errorCode.notFound }),
    );

    expect(mockImageProcessor.validarImagen).not.toHaveBeenCalled();
    expect(mockImageProcessor.generarDerivados).not.toHaveBeenCalled();
    expect(mockR2Storage.put).not.toHaveBeenCalled();
    expect(mockR2Storage.del).not.toHaveBeenCalled();
  });

  it('deleteDerivados borra cada derivado bajo derivados/<recurso>/', async () => {
    const storage = createR2MediaStorage(mockImageProcessor as unknown as ImageProcessor);
    await storage.deleteDerivados(['clave-320.webp', 'clave-full.webp'], 'foto');

    expect(mockR2Storage.del).toHaveBeenCalledTimes(2);
    expect(mockR2Storage.del).toHaveBeenCalledWith('derivados/foto/clave-320.webp');
    expect(mockR2Storage.del).toHaveBeenCalledWith('derivados/foto/clave-full.webp');
  });

  it('deleteDerivados borra derivados de panorama', async () => {
    const storage = createR2MediaStorage(mockImageProcessor as unknown as ImageProcessor);
    await storage.deleteDerivados(['clave-full.webp'], 'panorama');

    expect(mockR2Storage.del).toHaveBeenCalledTimes(1);
    expect(mockR2Storage.del).toHaveBeenCalledWith('derivados/panorama/clave-full.webp');
  });
});

describe('archivarDerivados', () => {
  const clave = 'actual.webp';
  const origen = 'derivados/panorama/actual.webp';
  const archivo = 'softdeleted/panorama/actual.webp';
  const original = { bytes: Buffer.from('actual'), tipo: 'image/webp', revision: 'vigente' };
  const residual = { bytes: Buffer.from('viejo'), tipo: 'text/plain', revision: 'anterior' };
  const objetos = new Map<string, typeof original>();
  const storage = createR2MediaStorage(mockImageProcessor);
  const request: ArchivarDerivadosRequest = {
    claves: [clave],
    recurso: 'panorama',
    modo: 'nueva',
    antesDeSolicitarR2: () => {},
  };

  beforeEach(() => {
    objetos.clear();
    vi.resetAllMocks();
    mockR2Storage.head.mockImplementation(async (key: string) => {
      const objeto = objetos.get(key);
      if (!objeto) throw new NotFound({ message: key, $metadata: { httpStatusCode: 404 } });
      return { contentLength: objeto.bytes.length, contentType: objeto.tipo };
    });
    mockR2Storage.copy.mockImplementation(async (source: string, destination: string) => {
      const objeto = objetos.get(source);
      if (!objeto) throw new NoSuchKey({ message: source, $metadata: { httpStatusCode: 404 } });
      objetos.set(destination, { ...objeto, bytes: Buffer.from(objeto.bytes) });
    });
    mockR2Storage.del.mockImplementation(async (key: string) => {
      objetos.delete(key);
    });
  });

  it.each(['nueva', 'eliminada-sin-vencimiento'] as const)(
    '%s sobrescribe el archivo residual con los bytes y metadatos actuales y conserva el origen',
    async (modo) => {
      objetos.set(origen, original);
      objetos.set(archivo, residual);

      await expect(storage.archivarDerivados({ ...request, modo })).resolves.toEqual({
        faltantes: [],
      });
      expect(objetos.get(archivo)).toEqual(original);
      expect(objetos.get(origen)).toEqual(original);
    },
  );

  it.each(['nueva', 'eliminada-sin-vencimiento'] as const)(
    '%s conserva el archivo sin origen, pero no lo cuenta como verificado',
    async (modo) => {
      objetos.set(archivo, residual);

      await expect(storage.archivarDerivados({ ...request, modo })).resolves.toEqual({
        faltantes: [{ clave, motivo: 'sin-fuente-verificable' }],
      });
      expect(objetos).toEqual(new Map([[archivo, residual]]));
    },
  );

  it('reutiliza el archivo confirmado aunque difiera del original disponible', async () => {
    objetos.set(origen, original);
    objetos.set(archivo, residual);

    await expect(
      storage.archivarDerivados({ ...request, modo: 'reintento-con-vencimiento' }),
    ).resolves.toEqual({ faltantes: [] });
    expect(objetos.get(archivo)).toEqual(residual);
    expect(mockR2Storage.copy).not.toHaveBeenCalled();
    expect(mockR2Storage.head.mock.calls).toEqual([[archivo]]);
  });

  it('repara un archivo confirmado ausente desde el original de foto', async () => {
    const foto = 'derivados/foto/actual.webp';
    objetos.set(foto, original);

    await expect(
      storage.archivarDerivados({ ...request, recurso: 'foto', modo: 'reintento-con-vencimiento' }),
    ).resolves.toEqual({ faltantes: [] });
    expect(objetos.get('softdeleted/foto/actual.webp')).toEqual(original);
    expect(objetos.get(foto)).toEqual(original);
  });

  it('DELETE archiva los bytes de cada nombre histórico sin normalizar su clave', async () => {
    const claves = [
      'legacy-photo.webp',
      'legacy_photo.webp',
      'Legacy_Photo.WEBP',
      '~V1..front.JPG',
      '_sinExtension',
      '-plano',
    ];
    const property: PropertyDto = {
      id: 'p1',
      slug: 'casa',
      codigo: 'JF-0001',
      status: 'HIDDEN',
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa' },
      precio: 10,
      departamento: 'Antioquia',
      municipio: 'Medellín',
      destacada: false,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      fotos: [{ derivados: claves.map((clave) => ({ clave, ancho: 640, alto: 320 })) }],
    };
    for (const clave of claves)
      objetos.set(`derivados/foto/${clave}`, { ...original, bytes: Buffer.from(clave) });
    const properties = {
      acquireTransitionLock: async () => ({
        property,
        id: property.id,
        lockToken: 'titular',
        lockExpiresAtMs: 600_000,
      }),
      enterTransitionMedia: vi.fn(),
      retirarExpiracion: vi.fn(),
      releaseTransitionLock: async () => true,
      softDelete: vi.fn().mockResolvedValue({ property: { ...property, status: 'DELETED' } }),
      restore: vi.fn(),
    };
    const eliminar = new EliminarPropertyUseCase(
      properties,
      { revalidate: async () => ({ ok: true }) },
      storage,
      new NoopLogger(),
      () => 0,
    );
    await eliminar.execute({ idOrSlug: property.slug });
    expect(properties.softDelete).toHaveBeenCalledWith(property.id, {
      lockToken: 'titular',
      fijarExpiracion: true,
    });
    for (const clave of claves) {
      expect(objetos.get(`softdeleted/foto/${clave}`)?.bytes).toEqual(Buffer.from(clave));
      expect(objetos.has(`derivados/foto/${clave}`)).toBe(false);
    }
  });

  it.each([
    ['nueva', 'sin-fuente-verificable'],
    ['eliminada-sin-vencimiento', 'sin-fuente-verificable'],
    ['reintento-con-vencimiento', 'ausente'],
  ] as const)(
    'si el origen desaparece al copiar, %s informa %s sin tocar el destino',
    async (modo, motivo) => {
      objetos.set(origen, original);
      if (modo !== 'reintento-con-vencimiento') objetos.set(archivo, residual);
      mockR2Storage.copy.mockRejectedValueOnce(
        new NoSuchKey({
          message: 'origen ausente',
          $metadata: { httpStatusCode: 404, attempts: 1 },
        }),
      );
      const antesDeSolicitarR2 = vi.fn();
      await expect(
        storage.archivarDerivados({ ...request, modo, antesDeSolicitarR2 }),
      ).resolves.toEqual({ faltantes: [{ clave, motivo }] });
      expect(mockR2Storage.head.mock.calls).toEqual(
        modo === 'reintento-con-vencimiento' ? [[archivo], [origen]] : [[origen], [archivo]],
      );
      expect(antesDeSolicitarR2).toHaveBeenCalledTimes(3);
      expect(objetos.get(archivo)).toEqual(
        modo === 'reintento-con-vencimiento' ? undefined : residual,
      );
    },
  );

  it.each([2, undefined])(
    'COPY NoSuchKey sin prueba de un solo intento (%s) detiene el archivo',
    async (attempts) => {
      objetos.set(origen, original);
      const error = new NoSuchKey({
        message: 'origen',
        $metadata: { httpStatusCode: 404, attempts },
      });
      mockR2Storage.copy.mockRejectedValueOnce(error);
      await expect(storage.archivarDerivados(request)).rejects.toBe(error);
      expect(mockR2Storage.head.mock.calls).toEqual([[origen]]);
    },
  );

  it('no consulta el residual si el lease vence al recibir NoSuchKey del COPY', async () => {
    objetos.set(origen, original);
    const exigirLease = vi.fn();
    const vencido = new ApiError(errorCode.conflict, 'Lease vencido');
    mockR2Storage.copy.mockImplementationOnce(async () => {
      exigirLease.mockImplementation(() => {
        throw vencido;
      });
      throw new NoSuchKey({ message: 'origen', $metadata: { attempts: 1, httpStatusCode: 404 } });
    });
    await expect(
      storage.archivarDerivados({ ...request, antesDeSolicitarR2: exigirLease }),
    ).rejects.toBe(vencido);
    expect(mockR2Storage.head.mock.calls).toEqual([[origen]]);
  });

  it.each(['nueva', 'reintento-con-vencimiento', 'eliminada-sin-vencimiento'] as const)(
    '%s distingue ausencia en ambos prefijos',
    async (modo) => {
      mockR2Storage.head.mockRejectedValueOnce(
        new NoSuchKey({ message: clave, $metadata: { httpStatusCode: 404 } }),
      );

      await expect(storage.archivarDerivados({ ...request, modo })).resolves.toEqual({
        faltantes: [{ clave, motivo: 'ausente' }],
      });
      expect(mockR2Storage.copy).not.toHaveBeenCalled();
    },
  );

  it('completa una lista vacía sin ejecutar la guardia ni tocar R2', async () => {
    const antesDeSolicitarR2 = vi.fn(() => {
      throw new Error('guardia inesperada');
    });

    await expect(
      storage.archivarDerivados({ ...request, claves: [], antesDeSolicitarR2 }),
    ).resolves.toEqual({ faltantes: [] });
    expect(antesDeSolicitarR2).not.toHaveBeenCalled();
    for (const metodo of Object.values(mockR2Storage)) expect(metodo).not.toHaveBeenCalled();
  });

  it.each([
    Object.assign(new Error('Access denied'), {
      name: 'AccessDenied',
      $metadata: { httpStatusCode: 403 },
    }),
    Object.assign(new Error('Connection timed out'), { name: 'TimeoutError' }),
    Object.assign(new Error('Bucket missing'), {
      name: 'NoSuchBucket',
      $metadata: { httpStatusCode: 404 },
    }),
  ])('propaga $name en lugar de reportar un objeto faltante', async (error) => {
    mockR2Storage.head.mockRejectedValueOnce(error);

    await expect(
      storage.archivarDerivados({ ...request, claves: [clave, 'siguiente.webp'] }),
    ).rejects.toBe(error);
    expect(mockR2Storage.head.mock.calls).toEqual([[origen]]);
    expect(mockR2Storage.copy).not.toHaveBeenCalled();
  });

  it('propaga una copia incierta y no emite otra petición ni limpia el archivo parcial', async () => {
    const otro = 'derivados/panorama/otro.webp';
    objetos.set(otro, original);
    objetos.set(origen, original);
    objetos.set(archivo, residual);
    const timeout = Object.assign(new Error('Connection lost during copy'), {
      name: 'TimeoutError',
    });
    mockR2Storage.copy
      .mockImplementationOnce(async (source: string, destination: string) => {
        objetos.set(destination, original);
        expect(source).toBe(otro);
      })
      .mockRejectedValueOnce(timeout);

    await expect(
      storage.archivarDerivados({ ...request, claves: ['otro.webp', clave, 'siguiente.webp'] }),
    ).rejects.toBe(timeout);
    expect(mockR2Storage.head.mock.calls).toEqual([[otro], [origen]]);
    expect(mockR2Storage.copy).toHaveBeenCalledTimes(2);
    expect(objetos.get('softdeleted/panorama/otro.webp')).toEqual(original);
    expect(objetos.get(origen)).toEqual(original);
    expect(objetos.get(archivo)).toEqual(residual);
    expect(mockR2Storage.del).not.toHaveBeenCalled();
  });

  it('si vence el lease entre HEAD y COPY, rechaza sin copiar ni procesar otra clave', async () => {
    objetos.set(origen, original);
    objetos.set(archivo, residual);
    const vencido = new Error('Lease vencido');
    const antesDeSolicitarR2 = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(vencido);

    await expect(
      storage.archivarDerivados({
        ...request,
        claves: [clave, 'siguiente.webp'],
        antesDeSolicitarR2,
      }),
    ).rejects.toBe(vencido);
    expect(mockR2Storage.head.mock.calls).toEqual([[origen]]);
    expect(mockR2Storage.copy).not.toHaveBeenCalled();
    expect(objetos.get(archivo)).toEqual(residual);
  });
});
