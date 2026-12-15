import { describe, expect, it, vi } from 'vitest';
import { ApiError, errorCode } from '../../../domain/errors/api-error';
import {
  RechazoDefinitivoMedia,
  type MediaStorageConRestauracion,
} from '../../ports/media-storage';
import type { PropertyDto, PropertyTransitionRepository } from '../../ports/properties-repository';
import { RestaurarPropertyUseCase } from './restaurar-property';

const property: PropertyDto = {
  id: 'canónico',
  slug: 'casa',
  codigo: 'JF-0001',
  status: 'DELETED',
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
const resultadoRestaurado = {
  property: { ...property, status: 'HIDDEN', expiresAt: undefined },
} as const;
const rechazo = new RechazoDefinitivoMedia(new Error('permiso'));

function fixture(campos: Partial<PropertyDto> = {}) {
  let ahora = 0;
  const lock = {
    id: property.id,
    property: { ...property, ...campos },
    lockToken: 'titular',
    lockExpiresAtMs: 600_000,
  };
  const properties = {
    acquireTransitionLock: vi
      .fn<PropertyTransitionRepository['acquireTransitionLock']>()
      .mockResolvedValue(lock),
    enterTransitionMedia: vi
      .fn<PropertyTransitionRepository['enterTransitionMedia']>()
      .mockResolvedValue(undefined),
    restore: vi
      .fn<PropertyTransitionRepository['restore']>()
      .mockResolvedValue(resultadoRestaurado),
    retirarExpiracion: vi
      .fn<PropertyTransitionRepository['retirarExpiracion']>()
      .mockResolvedValue(undefined),
    releaseTransitionLock: vi
      .fn<PropertyTransitionRepository['releaseTransitionLock']>()
      .mockResolvedValue(true),
    softDelete: vi.fn<PropertyTransitionRepository['softDelete']>(),
  };
  const media = {
    restaurarDerivados: vi
      .fn<MediaStorageConRestauracion['restaurarDerivados']>()
      .mockResolvedValue(undefined),
    purgarDerivadosArchivados: vi
      .fn<MediaStorageConRestauracion['purgarDerivadosArchivados']>()
      .mockResolvedValue(undefined),
  };
  const logger = { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() };
  const revalidate = vi.fn().mockResolvedValue({ ok: true });
  const uc = new RestaurarPropertyUseCase(properties, { revalidate }, media, logger, () => ahora);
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

describe('RestaurarPropertyUseCase', () => {
  it('propiedad DELETED con media: lock → leer claves → restaurar derivados → confirmar Firestore → revalidar → purgar → release', async () => {
    const f = fixture(conMedia);
    await f.ejecutar();
    expect(f.properties.acquireTransitionLock).toHaveBeenCalledWith(property.slug);
    expect(f.media.restaurarDerivados).toHaveBeenCalledWith({
      claves: { foto: ['actual.webp'], panorama: ['actual.webp'] },
      antesDeSolicitarR2: expect.any(Function),
    });
    expect(f.properties.restore).toHaveBeenCalledWith(property.id, { lockToken: 'titular' });
    expect(f.revalidate).toHaveBeenCalledWith('propiedades');
    expect(f.media.purgarDerivadosArchivados).toHaveBeenCalledWith({
      claves: { foto: ['actual.webp'], panorama: ['actual.webp'] },
      antesDeSolicitarR2: expect.any(Function),
    });
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
    expect(f.logger.info).toHaveBeenCalledWith('property_restored', {
      id: property.id,
      hayMedia: true,
      revalidado: true,
      operacion: 'restore',
    });
  });

  it('propiedad DELETED sin media: lock → confirmar Firestore → revalidar → release (sin llamadas R2)', async () => {
    const f = fixture();
    await f.ejecutar();
    expect(f.properties.acquireTransitionLock).toHaveBeenCalledWith(property.slug);
    expect(f.media.restaurarDerivados).not.toHaveBeenCalled();
    expect(f.properties.restore).toHaveBeenCalledWith(property.id, { lockToken: 'titular' });
    expect(f.revalidate).toHaveBeenCalledWith('propiedades');
    expect(f.media.purgarDerivadosArchivados).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
    expect(f.logger.info).toHaveBeenCalledWith('property_restored', {
      id: property.id,
      hayMedia: false,
      revalidado: true,
      operacion: 'restore',
    });
  });

  it('propiedad ACTIVE: lock → confirmar Firestore (no-op) → release (sin media, sin revalidación)', async () => {
    const f = fixture({ status: 'ACTIVE', ...conMedia });
    await f.ejecutar();
    expect(f.properties.acquireTransitionLock).toHaveBeenCalledWith(property.slug);
    expect(f.media.restaurarDerivados).not.toHaveBeenCalled();
    expect(f.properties.restore).toHaveBeenCalledWith(property.id, { lockToken: 'titular' });
    expect(f.revalidate).not.toHaveBeenCalled();
    expect(f.media.purgarDerivadosArchivados).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
    expect(f.logger.info).toHaveBeenCalledWith('property_restore_noop', {
      id: property.id,
      status: 'ACTIVE',
      operacion: 'restore',
    });
  });

  it('propiedad HIDDEN: lock → confirmar Firestore (no-op) → release (sin media, sin revalidación)', async () => {
    const f = fixture({ status: 'HIDDEN', ...conMedia });
    await f.ejecutar();
    expect(f.properties.acquireTransitionLock).toHaveBeenCalledWith(property.slug);
    expect(f.media.restaurarDerivados).not.toHaveBeenCalled();
    expect(f.properties.restore).toHaveBeenCalledWith(property.id, { lockToken: 'titular' });
    expect(f.revalidate).not.toHaveBeenCalled();
    expect(f.media.purgarDerivadosArchivados).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
    expect(f.logger.info).toHaveBeenCalledWith('property_restore_noop', {
      id: property.id,
      status: 'HIDDEN',
      operacion: 'restore',
    });
  });

  it('manifiesto corrupto: error → retirar expiración → release', async () => {
    const f = fixture({
      status: 'DELETED',
      fotos: [imagen],
      panoramas: [{ derivados: [] }],
    });
    await expect(f.ejecutar()).rejects.toMatchObject({ code: errorCode.internal });
    expect(f.properties.retirarExpiracion).toHaveBeenCalledWith(property.id, 'titular');
    expect(f.properties.restore).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
    expect(f.logger.error).toHaveBeenCalledWith(
      'property_restore_invalid_manifest',
      expect.any(Error),
      { id: property.id },
    );
  });

  it('restauración rechazada por R2 (RechazoDefinitivoMedia): error propagado, Firestore untouched', async () => {
    const f = fixture(conMedia);
    f.media.restaurarDerivados.mockRejectedValue(rechazo);
    await expect(f.ejecutar()).rejects.toBe(rechazo);
    expect(f.properties.restore).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
  });

  it('fallo de revalidación: restore confirmado, purga igualmente', async () => {
    const f = fixture(conMedia);
    f.revalidate.mockResolvedValue({ ok: false });
    await f.ejecutar();
    expect(f.properties.restore).toHaveBeenCalledWith(property.id, { lockToken: 'titular' });
    expect(f.revalidate).toHaveBeenCalledWith('propiedades');
    expect(f.media.purgarDerivadosArchivados).toHaveBeenCalledWith({
      claves: { foto: ['actual.webp'], panorama: ['actual.webp'] },
      antesDeSolicitarR2: expect.any(Function),
    });
    expect(f.logger.info).toHaveBeenCalledWith('property_restored', {
      id: property.id,
      hayMedia: true,
      revalidado: false,
      operacion: 'restore',
    });
  });

  it('fallo de purge tras commit confirmado: restore exitoso, log de error', async () => {
    const f = fixture(conMedia);
    const purgeError = new Error('R2 purge failed');
    f.media.purgarDerivadosArchivados.mockRejectedValue(purgeError);
    await f.ejecutar();
    expect(f.properties.restore).toHaveBeenCalledWith(property.id, { lockToken: 'titular' });
    expect(f.revalidate).toHaveBeenCalledWith('propiedades');
    expect(f.logger.error).toHaveBeenCalledWith('property_restore_media_purge_failed', purgeError, {
      id: property.id,
      operacion: 'restore',
      claves: { foto: ['actual.webp'], panorama: ['actual.webp'] },
    });
    expect(f.logger.info).toHaveBeenCalledWith('property_restored', {
      id: property.id,
      hayMedia: true,
      revalidado: true,
      operacion: 'restore',
    });
  });

  it('lock vencido durante operación: 409 CONFLICT, release sin confirmar', async () => {
    const f = fixture(conMedia);
    f.vencer();
    await expect(f.ejecutar()).rejects.toMatchObject({ code: errorCode.conflict });
    expect(f.properties.restore).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
  });

  it('enterTransitionMedia rechazado (token inválido): 409 CONFLICT, release', async () => {
    const f = fixture(conMedia);
    f.properties.enterTransitionMedia.mockRejectedValue(
      new ApiError(errorCode.conflict, 'Token inválido'),
    );
    await expect(f.ejecutar()).rejects.toMatchObject({ code: errorCode.conflict });
    expect(f.properties.restore).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
  });

  it('propiedad no encontrada: 404 NOT_FOUND propagado', async () => {
    const f = fixture();
    f.properties.acquireTransitionLock.mockRejectedValue(
      new ApiError(errorCode.notFound, 'Propiedad no encontrada'),
    );
    await expect(f.ejecutar()).rejects.toMatchObject({ code: errorCode.notFound });
    expect(f.properties.restore).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).not.toHaveBeenCalled();
  });

  it('lista de media vacía (sin derivados): éxito sin llamadas R2', async () => {
    const f = fixture({
      status: 'DELETED',
      fotos: [],
      panoramas: [],
    });
    await f.ejecutar();
    expect(f.media.restaurarDerivados).not.toHaveBeenCalled();
    expect(f.properties.restore).toHaveBeenCalledWith(property.id, { lockToken: 'titular' });
    expect(f.revalidate).toHaveBeenCalledWith('propiedades');
    expect(f.media.purgarDerivadosArchivados).not.toHaveBeenCalled();
    expect(f.properties.releaseTransitionLock).toHaveBeenCalledWith(property.id, 'titular');
  });
});
