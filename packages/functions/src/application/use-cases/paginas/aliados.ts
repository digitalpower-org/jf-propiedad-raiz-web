// US4.7 — Empresas aliadas de la portada: lectura pública y guardado de la lista completa.

import type { UseCase } from '../../use-case';
import type { Logger } from '../../ports/logger';
import type { MediaStorage } from '../../ports/media-storage';
import type {
  AliadosContenido,
  AliadosDto,
  AliadosRepository,
} from '../../ports/paginas-repository';
import type { RevalidateContent } from '../../revalidation/revalidate-content';

export class ObtenerAliadosUseCase implements UseCase<void, AliadosDto> {
  constructor(private readonly aliados: AliadosRepository) {}

  async execute(): Promise<AliadosDto> {
    return (await this.aliados.obtener()) ?? { empresas: [], updatedAt: null };
  }
}

export interface ActualizarAliadosCommand extends AliadosContenido {
  readonly expectedUpdatedAt: string | null;
}

export interface ActualizarAliadosDeps {
  readonly aliados: AliadosRepository;
  readonly revalidateContent: RevalidateContent;
  readonly mediaStorage: MediaStorage;
  readonly logger: Logger;
}

const clavesDeLogos = (contenido: AliadosContenido | null): string[] =>
  contenido?.empresas.flatMap((e) => e.logo?.derivados.map((d) => d.clave) ?? []) ?? [];

export class ActualizarAliadosUseCase implements UseCase<ActualizarAliadosCommand, AliadosDto> {
  constructor(private readonly deps: ActualizarAliadosDeps) {}

  async execute({ empresas, expectedUpdatedAt }: ActualizarAliadosCommand): Promise<AliadosDto> {
    const { aliados, revalidateContent, mediaStorage, logger } = this.deps;
    const anterior = await aliados.obtener();
    const guardado = await aliados.guardar({ empresas }, expectedUpdatedAt);

    // Los logos sin uso se borran después de guardar: un conflicto no debe perder archivos, y un
    // fallo de almacenamiento no debe hacer creer que la lista no se guardó.
    const enUso = new Set(clavesDeLogos(guardado));
    const sinUso = clavesDeLogos(anterior).filter((clave) => !enUso.has(clave));
    if (sinUso.length > 0) {
      try {
        await mediaStorage.deleteDerivados(sinUso, 'foto');
      } catch (error) {
        logger.error(
          'aliados_logos_sin_borrar',
          error instanceof Error ? error : new Error(String(error)),
          { claves: sinUso },
        );
      }
    }

    await revalidateContent.revalidate('aliados');
    return guardado;
  }
}
