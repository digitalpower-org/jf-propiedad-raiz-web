import { describe, expect, it, vi } from 'vitest';

import type {
  ActualizarPropertyInputDto,
  PropertiesRepository,
} from '../../ports/properties-repository';
import type { ContentResource } from '../../revalidation/revalidate-content';
import { RevalidateContent } from '../../revalidation/revalidate-content';
import { ApiError } from '../../../domain/errors/api-error';
import { errorCode } from '../../../domain/errors/errorCatalog';
import { ActualizarPropertyUseCase } from './actualizar-property';
import { TranslationService } from '../../translation/translation-service';
import { NoopLogger } from '../../../infrastructure/logging/noop-logger';
import type { Translator } from '../../ports/translator';
import type { PropertyDto } from '../../ports/properties-repository';

class FakeRevalidateContent extends RevalidateContent {
  override revalidate = vi.fn((_resource: ContentResource) => Promise.resolve({ ok: true }));

  constructor() {
    super({
      gateway: { revalidate: async () => ({ ok: true }) },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
    });
  }
}

function makeIncompleteProperty(): PropertyDto {
  return {
    id: 'doc-1',
    codigo: 'JF-0001',
    slug: 'casa-jf-0001',
    status: 'HIDDEN',
    operacion: 'VENTA',
    tipo: 'CASA',
    titulo: { es: 'Casa bonita' },
    precio: 200000000,
    departamento: 'Antioquia',
    municipio: 'Medellín',
    createdAt: '2026-01-15T10:00:00.000Z',
    updatedAt: '2026-01-15T10:00:00.000Z',
    destacada: false,
    fotos: [],
  };
}

function makePorts() {
  const translator: Translator = {
    translate: vi
      .fn()
      .mockImplementation((inputs: readonly { fieldPath: string; text: string }[]) => ({
        outputs: inputs.map((i) => ({ fieldPath: i.fieldPath, translated: i.text })),
        hasErrors: false,
      })),
  };
  return {
    properties: {
      create: vi.fn(),
      findByIdOrSlug: vi.fn(),
      listPublico: vi.fn(),
      listAdmin: vi.fn(),
      getFeatured: vi.fn(),
      update: vi.fn<PropertiesRepository['update']>(),
      activate: vi.fn(),
      hide: vi.fn(),
      softDelete: vi.fn(),
    },
    revalidateContent: new FakeRevalidateContent(),
    videoValidator: {
      validate: vi.fn().mockResolvedValue(undefined),
    },
    translationService: new TranslationService({ translator, logger: new NoopLogger() }),
    mediaStorage: {
      deleteDerivados: vi.fn().mockResolvedValue(undefined),
    },
    logger: {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  };
}

describe('ActualizarPropertyUseCase', () => {
  it('llena properties.update con idOrSlug e input, y dispara revalidación', async () => {
    const ports = makePorts();
    const input: ActualizarPropertyInputDto = {
      precio: 200000000,
    };

    // Mock findByIdOrSlug to return an incomplete property (no auto-activation)
    ports.properties.findByIdOrSlug.mockResolvedValue({
      property: makeIncompleteProperty(),
      esPublico: false,
    });
    // Mock update to return the updated property
    ports.properties.update.mockResolvedValue({
      property: { ...makeIncompleteProperty(), precio: 200000000 },
    });

    const useCase = new ActualizarPropertyUseCase(
      ports.properties,
      ports.revalidateContent,
      ports.videoValidator,
      ports.logger,
      ports.translationService,
      ports.mediaStorage,
    );

    await useCase.execute({
      idOrSlug: 'doc-1',
      input,
    });

    expect(ports.properties.update).toHaveBeenCalledWith('doc-1', input, {
      validateCandidate: expect.any(Function),
    });
    expect(ports.revalidateContent.revalidate).toHaveBeenCalledWith('propiedades');
    expect(ports.logger.info).toHaveBeenCalledWith('property_updated', {
      idOrSlug: 'doc-1',
    });
  });

  it('propaga el error si properties.update falla', async () => {
    const ports = makePorts();
    ports.properties.findByIdOrSlug.mockResolvedValue({
      property: makeIncompleteProperty(),
      esPublico: false,
    });
    ports.properties.update.mockRejectedValue(new Error('error_actualizando'));

    const useCase = new ActualizarPropertyUseCase(
      ports.properties,
      ports.revalidateContent,
      ports.videoValidator,
      ports.logger,
      ports.translationService,
      ports.mediaStorage,
    );

    await expect(
      useCase.execute({
        idOrSlug: 'doc-1',
        input: { precio: 200000000 },
      }),
    ).rejects.toThrow('error_actualizando');
  });

  it('valida cada URL de YouTube antes de actualizar', async () => {
    const ports = makePorts();
    const input: ActualizarPropertyInputDto = {
      precio: 200000000,
      videos: ['https://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/abc123'],
    };

    ports.properties.findByIdOrSlug.mockResolvedValue({
      property: makeIncompleteProperty(),
      esPublico: false,
    });
    ports.properties.update.mockResolvedValue({
      property: { ...makeIncompleteProperty(), precio: 200000000 },
    });
    const useCase = new ActualizarPropertyUseCase(
      ports.properties,
      ports.revalidateContent,
      ports.videoValidator,
      ports.logger,
      ports.translationService,
      ports.mediaStorage,
    );

    await useCase.execute({
      idOrSlug: 'doc-1',
      input,
    });

    expect(ports.videoValidator.validate).toHaveBeenCalledTimes(2);
    expect(ports.videoValidator.validate).toHaveBeenCalledWith('https://youtu.be/dQw4w9WgXcQ');
    expect(ports.videoValidator.validate).toHaveBeenCalledWith('https://youtu.be/abc123');
  });

  it('rechaza cuando una URL de YouTube es inválida en actualización', async () => {
    const ports = makePorts();
    ports.videoValidator.validate.mockRejectedValueOnce(new Error('URL de YouTube inválida'));
    ports.properties.findByIdOrSlug.mockResolvedValue({
      property: makeIncompleteProperty(),
      esPublico: false,
    });
    ports.properties.update.mockResolvedValue({
      property: { ...makeIncompleteProperty(), precio: 200000000 },
    });
    const useCase = new ActualizarPropertyUseCase(
      ports.properties,
      ports.revalidateContent,
      ports.videoValidator,
      ports.logger,
      ports.translationService,
      ports.mediaStorage,
    );

    await expect(
      useCase.execute({
        idOrSlug: 'doc-1',
        input: {
          precio: 200000000,
          videos: ['https://youtu.be/invalido'],
        },
      }),
    ).rejects.toThrow('URL de YouTube inválida');

    expect(ports.properties.update).not.toHaveBeenCalled();
  });

  it('AC4.3.1 | el error de un video dice cuál de los enlaces falló', async () => {
    const ports = makePorts();
    const issue = 'El video no existe o es privado.';
    ports.videoValidator.validate
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(
        new ApiError(errorCode.validationError, 'x', [{ field: 'videos', issue }]),
      );
    const useCase = new ActualizarPropertyUseCase(
      ports.properties,
      ports.revalidateContent,
      ports.videoValidator,
      ports.logger,
      ports.translationService,
      ports.mediaStorage,
    );

    await expect(
      useCase.execute({
        idOrSlug: 'doc-1',
        input: { videos: ['https://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/aaaaaaaaaaa'] },
      }),
    ).rejects.toMatchObject({ details: [{ field: 'videos.1', issue }] });
    expect(ports.properties.update).not.toHaveBeenCalled();
  });

  describe('estado al guardar (AC4.1.6)', () => {
    const foto = { derivados: [] };
    const crear = (ports: ReturnType<typeof makePorts>) =>
      new ActualizarPropertyUseCase(
        ports.properties,
        ports.revalidateContent,
        ports.videoValidator,
        ports.logger,
        ports.translationService,
        ports.mediaStorage,
      );

    it('un HIDDEN completo sigue HIDDEN: guardar no lo activa', async () => {
      const ports = makePorts();
      const completo = { ...makeIncompleteProperty(), fotos: [foto] };
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: completo, esPublico: false });
      ports.properties.update.mockResolvedValue({ property: completo });

      const resultado = await crear(ports).execute({ idOrSlug: 'doc-1', input: { precio: 1 } });

      expect(resultado.property.status).toBe('HIDDEN');
      expect(ports.properties.activate).not.toHaveBeenCalled();
    });

    it('un ACTIVE que queda incompleto responde 422 con los campos y no escribe', async () => {
      const ports = makePorts();
      const activo = { ...makeIncompleteProperty(), status: 'ACTIVE' as const, fotos: [foto] };
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: activo, esPublico: false });
      let stored: PropertyDto = activo;
      ports.properties.update.mockImplementation(async (_target, patch, options) => {
        const candidate = { ...stored, fotos: patch.fotos ?? stored.fotos };
        options?.validateCandidate?.(candidate);
        stored = candidate;
        return { property: stored };
      });

      await expect(
        crear(ports).execute({ idOrSlug: 'doc-1', input: { fotos: [] } }),
      ).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field: 'fotos', issue: 'Se requiere al menos una foto' }],
      });
      expect(stored).toBe(activo);
      expect(ports.revalidateContent.revalidate).not.toHaveBeenCalled();
    });

    it('un ACTIVE que sigue completo se guarda y sigue ACTIVE', async () => {
      const ports = makePorts();
      const activo = { ...makeIncompleteProperty(), status: 'ACTIVE' as const, fotos: [foto] };
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: activo, esPublico: false });
      ports.properties.update.mockResolvedValue({ property: { ...activo, precio: 1 } });

      const resultado = await crear(ports).execute({ idOrSlug: 'doc-1', input: { precio: 1 } });

      expect(resultado.property.status).toBe('ACTIVE');
      expect(ports.properties.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('condición de la obra sobre la fusión', () => {
    const crear = (ports: ReturnType<typeof makePorts>) =>
      new ActualizarPropertyUseCase(
        ports.properties,
        ports.revalidateContent,
        ports.videoValidator,
        ports.logger,
        ports.translationService,
        ports.mediaStorage,
      );
    const conFusion = (ports: ReturnType<typeof makePorts>, inicial: PropertyDto) => {
      let stored = inicial;
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: inicial, esPublico: false });
      ports.properties.update.mockImplementation(async (_target, patch, options) => {
        const { condicion: guardada, ...resto } = stored;
        const condicion = patch.condicion === undefined ? guardada : patch.condicion;
        const candidate: PropertyDto = {
          ...resto,
          operacion: patch.operacion ?? stored.operacion,
          ...(condicion ? { condicion } : {}),
        };
        options?.validateCandidate?.(candidate);
        stored = candidate;
        return { property: stored };
      });
      return () => stored;
    };

    it('pasar a ALQUILER y borrar la condición a la vez se guarda (AC4.1.13)', async () => {
      const ports = makePorts();
      const guardado = conFusion(ports, { ...makeIncompleteProperty(), condicion: 'OBRA_NEGRA' });

      await crear(ports).execute({
        idOrSlug: 'doc-1',
        input: { operacion: 'ALQUILER', condicion: null },
      });

      expect(guardado()).toMatchObject({ operacion: 'ALQUILER' });
      expect(guardado()).not.toHaveProperty('condicion');
    });

    it('pasar a ALQUILER una venta en obra negra responde 422 y no escribe', async () => {
      const ports = makePorts();
      const venta: PropertyDto = { ...makeIncompleteProperty(), condicion: 'OBRA_NEGRA' };
      const guardado = conFusion(ports, venta);

      await expect(
        crear(ports).execute({ idOrSlug: 'doc-1', input: { operacion: 'ALQUILER' } }),
      ).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field: 'condicion', issue: expect.any(String) }],
      });
      expect(guardado()).toBe(venta);
    });

    it('pasar a ALQUILER cambiando a la vez la condición a USADO se guarda', async () => {
      const ports = makePorts();
      const guardado = conFusion(ports, {
        ...makeIncompleteProperty(),
        condicion: 'OBRA_NEGRA',
      });

      await crear(ports).execute({
        idOrSlug: 'doc-1',
        input: { operacion: 'ALQUILER', condicion: 'USADO' },
      });

      expect(guardado()).toMatchObject({ operacion: 'ALQUILER', condicion: 'USADO' });
    });
  });

  describe('purga de derivados en R2 (AC4.2.7)', () => {
    const imagen = (...claves: string[]) => ({
      derivados: claves.map((clave) => ({ clave, ancho: 640, alto: 640 })),
    });
    const crear = (ports: ReturnType<typeof makePorts>) =>
      new ActualizarPropertyUseCase(
        ports.properties,
        ports.revalidateContent,
        ports.videoValidator,
        ports.logger,
        ports.translationService,
        ports.mediaStorage,
      );

    it('borra los derivados de fotos y panorámicas quitadas tras guardar', async () => {
      const ports = makePorts();
      const anterior = {
        ...makeIncompleteProperty(),
        fotos: [imagen('foto-1-640.webp', 'foto-1-1920.webp'), imagen('foto-2-640.webp')],
        panoramas: [imagen('pano-1.webp'), imagen('pano-2.webp')],
      };
      const actualizada = {
        ...makeIncompleteProperty(),
        fotos: [imagen('foto-2-640.webp')],
        panoramas: [imagen('pano-2.webp')],
      };
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: anterior, esPublico: false });
      ports.properties.update.mockResolvedValue({ property: actualizada });

      await crear(ports).execute({
        idOrSlug: 'doc-1',
        input: { fotos: actualizada.fotos, panoramas: actualizada.panoramas },
      });

      expect(ports.mediaStorage.deleteDerivados.mock.calls).toEqual([
        [['foto-1-640.webp', 'foto-1-1920.webp'], 'foto'],
        [['pano-1.webp'], 'panorama'],
      ]);
      const borrado = ports.mediaStorage.deleteDerivados.mock.invocationCallOrder;
      expect(ports.properties.update.mock.invocationCallOrder[0]).toBeLessThan(borrado[0]!);
      expect(borrado[borrado.length - 1]!).toBeLessThan(
        ports.revalidateContent.revalidate.mock.invocationCallOrder[0]!,
      );
    });

    it('al vaciar fotos y panorámicas borra todos sus derivados', async () => {
      const ports = makePorts();
      const anterior = {
        ...makeIncompleteProperty(),
        fotos: [imagen('foto-1.webp')],
        panoramas: [imagen('pano-1.webp')],
      };
      const actualizada = { ...makeIncompleteProperty(), fotos: [], panoramas: [] };
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: anterior, esPublico: false });
      ports.properties.update.mockResolvedValue({ property: actualizada });

      await crear(ports).execute({ idOrSlug: 'doc-1', input: { fotos: [], panoramas: [] } });

      expect(ports.mediaStorage.deleteDerivados.mock.calls).toEqual([
        [['foto-1.webp'], 'foto'],
        [['pano-1.webp'], 'panorama'],
      ]);
    });

    it('no borra derivados cuando las claves se conservan o solo cambian de orden', async () => {
      const ports = makePorts();
      const fotoA = imagen('a-640.webp');
      const fotoB = imagen('b-640.webp');
      const pano = imagen('pano.webp');
      const anterior = {
        ...makeIncompleteProperty(),
        fotos: [fotoA, fotoB],
        panoramas: [pano],
      };
      const actualizada = { ...anterior, fotos: [fotoB, fotoA] };
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: anterior, esPublico: false });
      ports.properties.update.mockResolvedValue({ property: actualizada });

      await crear(ports).execute({ idOrSlug: 'doc-1', input: { fotos: [fotoB, fotoA] } });

      expect(ports.mediaStorage.deleteDerivados).not.toHaveBeenCalled();
    });

    it('no borra derivados si la actualización falla', async () => {
      const ports = makePorts();
      const anterior = {
        ...makeIncompleteProperty(),
        fotos: [imagen('foto-1.webp')],
      };
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: anterior, esPublico: false });
      ports.properties.update.mockRejectedValue(new Error('error_actualizando'));

      await expect(
        crear(ports).execute({ idOrSlug: 'doc-1', input: { fotos: [] } }),
      ).rejects.toThrow('error_actualizando');

      expect(ports.mediaStorage.deleteDerivados).not.toHaveBeenCalled();
      expect(ports.revalidateContent.revalidate).not.toHaveBeenCalled();
    });

    it('registra el fallo de limpieza sin impedir la actualización ni la revalidación', async () => {
      const ports = makePorts();
      const anterior = {
        ...makeIncompleteProperty(),
        fotos: [imagen('foto-1.webp')],
      };
      const actualizada = { ...makeIncompleteProperty(), fotos: [] };
      ports.properties.findByIdOrSlug.mockResolvedValue({ property: anterior, esPublico: false });
      ports.properties.update.mockResolvedValue({ property: actualizada });
      const fallo = new Error('R2 no disponible');
      ports.mediaStorage.deleteDerivados.mockRejectedValue(fallo);

      await expect(
        crear(ports).execute({ idOrSlug: 'doc-1', input: { fotos: [] } }),
      ).resolves.toMatchObject({ property: actualizada });

      expect(ports.logger.error).toHaveBeenCalledWith(
        'property_update_media_cleanup_failed',
        fallo,
        { id: 'doc-1', recurso: 'foto', claves: ['foto-1.webp'] },
      );
      expect(ports.revalidateContent.revalidate).toHaveBeenCalledWith('propiedades');
    });
  });
});
