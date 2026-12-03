import { describe, expect, it, vi } from 'vitest';

import type { FiltrosListadoAdmin } from '../../ports/properties-repository';
import { ListarAdminPropertiesUseCase } from './listar-admin-properties';

function makePorts() {
  return {
    properties: {
      create: vi.fn(),
      findByIdOrSlug: vi.fn(),
      listPublico: vi.fn(),
      listAdmin: vi.fn(),
      getFeatured: vi.fn(),
      update: vi.fn(),
      activate: vi.fn(),
      hide: vi.fn(),
      softDelete: vi.fn(),
    },
    logger: {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  };
}

const filtros: FiltrosListadoAdmin = {
  status: ['ACTIVE', 'HIDDEN'],
  operacion: ['VENTA'],
  destacada: [true, false],
};

describe('ListarAdminPropertiesUseCase', () => {
  it('delega en properties.listAdmin y retorna el resultado', async () => {
    const ports = makePorts();
    const useCase = new ListarAdminPropertiesUseCase(ports.properties, ports.logger);
    const esperado = { items: [], nextCursor: undefined };
    ports.properties.listAdmin.mockResolvedValue(esperado);

    const resultado = await useCase.execute(filtros);

    expect(ports.properties.listAdmin).toHaveBeenCalledWith(filtros);
    expect(resultado).toBe(esperado);
    expect(ports.logger.debug).toHaveBeenCalledWith('admin_properties_listed', {
      status: ['ACTIVE', 'HIDDEN'],
      operacion: ['VENTA'],
      destacada: [true, false],
      items: 0,
    });
  });

  it('propaga el error si properties.listAdmin falla', async () => {
    const ports = makePorts();
    ports.properties.listAdmin.mockRejectedValue(new Error('error_listando'));

    const useCase = new ListarAdminPropertiesUseCase(ports.properties, ports.logger);

    await expect(useCase.execute(filtros)).rejects.toThrow('error_listando');
  });
});
