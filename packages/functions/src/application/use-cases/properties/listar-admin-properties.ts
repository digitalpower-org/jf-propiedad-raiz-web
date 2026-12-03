import type { UseCase } from '../../use-case';
import type { Logger } from '../../ports/logger';
import type {
  FiltrosListadoAdmin,
  ListadoAdminResult,
  PropertiesRepository,
} from '../../ports/properties-repository';

/** Listado administrativo de inmuebles con filtros combinables y paginación por cursor. */
export class ListarAdminPropertiesUseCase implements UseCase<
  FiltrosListadoAdmin,
  ListadoAdminResult
> {
  constructor(
    private readonly properties: PropertiesRepository,
    private readonly logger: Logger,
  ) {}

  async execute(filtros: FiltrosListadoAdmin): Promise<ListadoAdminResult> {
    const resultado = await this.properties.listAdmin(filtros);

    this.logger.debug('admin_properties_listed', {
      status: filtros.status,
      operacion: filtros.operacion,
      destacada: filtros.destacada,
      items: resultado.items.length,
    });

    return resultado;
  }
}
