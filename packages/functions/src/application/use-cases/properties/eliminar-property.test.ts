import { describe, expect, it, vi } from 'vitest';
import { ApiError, errorCode } from '../../../domain/errors/api-error';
import { RechazoDefinitivoMedia, type MediaStorageConArchivo } from '../../ports/media-storage';
import type { PropertyDto, PropertyTransitionRepository } from '../../ports/properties-repository';
import { EliminarPropertyUseCase } from './eliminar-property';

const property: PropertyDto = {
  id: 'canónico',
  slug: 'casa',
  codigo: 'JF-0001',
  status: 'HIDDEN',
  operacion: 'VENTA',
  tipo: 'CASA',
  titulo: { es: 'Casa' },
  precio: 100,
  municipio: 'Medellín',
  departamento: 'Antioquia',
  destacada: false,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};
const imagen = { derivados: [{ clave: 'actual.webp', ancho: 640, alto: 480 }] };
const conMedia = { fotos: [imagen], panoramas: [imagen] };
const resultado = { property: { ...property, status: 'DELETED' } } as const;
const rechazo = new RechazoDefinitivoMedia(new Error('permiso'));

function fixture(campos: Partial<PropertyDto> = {}, expiresAt?: string) {
  let ahora = 0;
  const lock = {
    id: property.id,
    property: { ...property, ...campos },
    lockToken: 'titular',
    lockExpiresAtMs: 600_000,
    expiresAt,
  };
  const properties = {
    acquireTransitionLock: vi
      .fn<PropertyTransitionRepository['acquireTransitionLock']>()
      .mockResolvedValue(lock),
    enterTransitionMedia: vi
      .fn<PropertyTransitionRepository['enterTransitionMedia']>()
      .mockResolvedValue(undefined),
    softDelete: vi.fn<PropertyTransitionRepository['softDelete']>().mockResolvedValue(resultado),
    restore: vi.fn<PropertyTransitionRepository['restore']>(),
    retirarExpiracion: vi
      .fn<PropertyTransitionRepository['retirarExpiracion']>()
      .mockResolvedValue(undefined),
    releaseTransitionLock: vi
      .fn<PropertyTransitionRepository['releaseTransitionLock']>()
      .mockResolvedValue(true),
  };
  const media = {
    archivarDerivados: vi
      .fn<MediaStorageConArchivo['archivarDerivados']>()
      .mockResolvedValue({ faltantes: [] }),
    limpiarOriginales: vi
      .fn<MediaStorageConArchivo['limpiarOriginales']>()
      .mockResolvedValue(undefined),
  };
  const logger = { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() };
  const revalidate = vi.fn().mockResolvedValue({ ok: true });
  const uc = new EliminarPropertyUseCase(properties, { revalidate }, media, logger, () => ahora);
  return {
    properties,
    media,
    logger,
    revalidate,
    ejecutar: () => uc.execute({ idOrSlug: property.slug }),
    vencer: () => {
      ahora = lock.lockExpiresAtMs;
    },
  };
}

describe('EliminarPropertyUseCase', () => {
  it.each([undefined, '2026-11-01T00:00:00Z'])(
    'un manifiesto corrupto comprueba la expiración bajo token incluso sin Timestamp en la lectura (%s)',
    async (expiresAt) => {
      const f = fixture(
        {
          status: expiresAt ? 'DELETED' : 'HIDDEN',
          fotos: [imagen],
          panoramas: [{ derivados: [] }],
        },
        expiresAt,
      );
      await expect(f.ejecutar()).rejects.toMatchObject({ code: errorCode.internal });
      expect(f.properties.retirarExpiracion.mock.calls).toEqual([[property.id, 'titular']]);
      expect(f.properties.softDelete).not.toHaveBeenCalled();
      expect(f.properties.enterTransitionMedia).not.toHaveBeenCalled();
      expect(f.media.archivarDerivados).not.toHaveBeenCalled();
      expect(f.media.limpiarOriginales).not.toHaveBeenCalled();
      expect(f.revalidate).not.toHaveBeenCalled();
      expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
    },
  );
  it('sin medios confirma por id canónico y token, revalida una vez y libera sin entrar en media', async () => {
    const { properties, media, revalidate, logger, ejecutar } = fixture();
    await ejecutar();
    expect(properties.acquireTransitionLock).toHaveBeenCalledWith(property.slug);
    expect(properties.softDelete).toHaveBeenCalledWith(property.id, {
      lockToken: 'titular',
      fijarExpiracion: true,
    });
    expect(revalidate.mock.calls).toEqual([['propiedades']]);
    expect(logger.info).toHaveBeenCalledWith('property_deleted', {
      id: property.id,
      completo: true,
    });
    expect(properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
    expect(properties.enterTransitionMedia).not.toHaveBeenCalled();
    expect(media.archivarDerivados).not.toHaveBeenCalled();
    expect(media.limpiarOriginales).not.toHaveBeenCalled();
  });

  it.each([errorCode.propertyNotFound, errorCode.conflict])(
    'propaga %s al adquirir sin efectos posteriores',
    async (code) => {
      const f = fixture(conMedia);
      const error = new ApiError(code, 'sin lock');
      f.properties.acquireTransitionLock.mockRejectedValue(error);
      await expect(f.ejecutar()).rejects.toBe(error);
      expect(f.media.archivarDerivados).not.toHaveBeenCalled();
      expect(f.properties.softDelete).not.toHaveBeenCalled();
      expect(f.properties.releaseTransitionLock).not.toHaveBeenCalled();
      expect(f.revalidate).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['HIDDEN', undefined, 'nueva'],
    ['ACTIVE', undefined, 'nueva'],
    ['DELETED', undefined, 'eliminada-sin-vencimiento'],
    ['DELETED', '2020-01-01', 'reintento-con-vencimiento'],
  ] as const)(
    'archiva %s con vencimiento %s como %s antes de confirmar',
    async (status, vence, modo) => {
      const f = fixture({ ...conMedia, status }, vence);
      await f.ejecutar();
      expect(f.media.archivarDerivados.mock.calls.map(([r]) => [r.recurso, r.modo])).toEqual([
        ['foto', modo],
        ['panorama', modo],
      ]);
      const orden = [
        f.properties.enterTransitionMedia.mock.invocationCallOrder[0],
        ...f.media.archivarDerivados.mock.invocationCallOrder,
        f.properties.softDelete.mock.invocationCallOrder[0],
        f.revalidate.mock.invocationCallOrder[0],
        f.media.limpiarOriginales.mock.invocationCallOrder[0],
        f.properties.releaseTransitionLock.mock.invocationCallOrder[0],
      ];
      expect(orden).toEqual([...orden].sort((a, b) => a - b));
    },
  );

  it('un panorama faltante impide expirar o limpiar incluso la foto archivada', async () => {
    const f = fixture(conMedia);
    f.media.archivarDerivados
      .mockResolvedValueOnce({ faltantes: [] })
      .mockResolvedValueOnce({ faltantes: [{ clave: 'actual.webp', motivo: 'ausente' }] });
    await f.ejecutar();
    expect(f.properties.softDelete).toHaveBeenCalledWith(property.id, {
      lockToken: 'titular',
      fijarExpiracion: false,
    });
    expect(f.media.limpiarOriginales).not.toHaveBeenCalled();
    expect(f.logger.warn).toHaveBeenCalledWith('property_delete_media_incomplete', {
      id: property.id,
      faltantes: [{ recurso: 'panorama', clave: 'actual.webp', motivo: 'ausente' }],
    });
  });

  it.each([conMedia, { fotos: [imagen] }])(
    'no confirma ni inicia otro recurso si vence al terminar de archivar una foto',
    async (campos) => {
      const f = fixture(campos);
      f.media.archivarDerivados.mockImplementationOnce(async () => {
        f.vencer();
        return { faltantes: [] };
      });
      await expect(f.ejecutar()).rejects.toMatchObject({ code: errorCode.conflict });
      expect(f.media.archivarDerivados).toHaveBeenCalledTimes(1);
      expect(f.properties.softDelete).not.toHaveBeenCalled();
      expect(f.properties.releaseTransitionLock).not.toHaveBeenCalled();
      expect(f.revalidate).not.toHaveBeenCalled();
    },
  );

  it.each([
    [rechazo, 1],
    [new Error('desconectado'), 0],
  ] as const)(
    'archivo fallido %s: aborta sin limpieza y libera %i veces',
    async (fallo, libera) => {
      const f = fixture(conMedia);
      f.media.archivarDerivados.mockRejectedValueOnce(fallo);
      await expect(f.ejecutar()).rejects.toBe(fallo);
      expect(f.properties.releaseTransitionLock).toHaveBeenCalledTimes(libera);
      expect(f.properties.softDelete).not.toHaveBeenCalled();
      expect(f.revalidate).not.toHaveBeenCalled();
      expect(f.media.limpiarOriginales).not.toHaveBeenCalled();
    },
  );

  it.each([
    [rechazo, 1],
    [new Error('respuesta perdida'), 0],
  ] as const)(
    'limpieza fallida %s: no revierte el éxito y libera %i veces',
    async (fallo, libera) => {
      const f = fixture(conMedia);
      f.media.limpiarOriginales.mockRejectedValueOnce(fallo);
      await expect(f.ejecutar()).resolves.toBe(resultado);
      expect(f.properties.releaseTransitionLock).toHaveBeenCalledTimes(libera);
      expect(f.logger.error).toHaveBeenCalledWith(
        'property_delete_media_cleanup_failed',
        fallo,
        expect.objectContaining({ id: property.id }),
      );
      if (!libera)
        expect(f.logger.warn).toHaveBeenCalledWith(
          'property_transition_reconciliation_required',
          expect.objectContaining({ fase: 'media', etapa: 'limpieza' }),
        );
    },
  );

  it('un release fallido no oculta el error del commit ni revalida ni borra', async () => {
    const f = fixture(conMedia);
    const conflicto = new ApiError(errorCode.conflict, 'token ajeno');
    f.properties.softDelete.mockRejectedValue(conflicto);
    f.properties.releaseTransitionLock.mockRejectedValue(new Error('falló release'));
    await expect(f.ejecutar()).rejects.toBe(conflicto);
    expect(f.revalidate).not.toHaveBeenCalled();
    expect(f.media.limpiarOriginales).not.toHaveBeenCalled();
    expect(f.logger.error).toHaveBeenCalled();
  });

  it('registra un release rechazado sin convertir el éxito en error', async () => {
    const f = fixture();
    f.properties.releaseTransitionLock.mockResolvedValue(false);
    await expect(f.ejecutar()).resolves.toBe(resultado);
    expect(f.logger.warn).toHaveBeenCalledWith(
      'property_transition_reconciliation_required',
      expect.objectContaining({ motivo: 'release_rechazado' }),
    );
  });

  it('una excepción de release después del commit tampoco oculta el éxito', async () => {
    const f = fixture();
    f.properties.releaseTransitionLock.mockRejectedValue(new Error('falló release'));
    await expect(f.ejecutar()).resolves.toBe(resultado);
    expect(f.logger.error).toHaveBeenCalledWith(
      'property_transition_reconciliation_required',
      expect.any(Error),
      expect.objectContaining({ motivo: 'release_fallido' }),
    );
  });

  it('un rechazo de entrada antes de R2 no se trata como una copia incierta', async () => {
    const f = fixture(conMedia);
    const error = new ApiError(errorCode.conflict, 'perdió el token');
    f.properties.enterTransitionMedia.mockRejectedValue(error);
    await expect(f.ejecutar()).rejects.toBe(error);
    expect(f.media.archivarDerivados).not.toHaveBeenCalled();
    expect(f.properties.softDelete).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
  });

  it('fallo de revalidación: el commit sigue siendo exitoso y limpia originales', async () => {
    const f = fixture(conMedia);
    f.revalidate.mockResolvedValue({ ok: false });
    await expect(f.ejecutar()).resolves.toBe(resultado);
    expect(f.revalidate).toHaveBeenCalledWith('propiedades');
    expect(f.media.limpiarOriginales).toHaveBeenCalledWith({
      claves: { foto: ['actual.webp'], panorama: ['actual.webp'] },
      antesDeSolicitarR2: expect.any(Function),
    });
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledTimes(1);
  });
});
