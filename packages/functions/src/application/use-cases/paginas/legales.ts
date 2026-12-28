// US4.6 — Textos legales editables: lectura pública y guardado con traducción al inglés.

import type { UseCase } from '../../use-case';
import type { Logger } from '../../ports/logger';
import type {
  DocumentoLegal,
  LegalesRepository,
  TextoLegalDto,
} from '../../ports/paginas-repository';
import type { RevalidateContent } from '../../revalidation/revalidate-content';
import type { TranslationService } from '../../translation/translation-service';
import {
  translateContentFields,
  type ContentTranslatableInput,
} from '../../translation/content-translations';

/** Devuelve `null` si el documento no se ha editado: el sitio muestra entonces su texto base. */
export class ObtenerLegalUseCase implements UseCase<DocumentoLegal, TextoLegalDto | null> {
  constructor(private readonly legales: LegalesRepository) {}

  execute(documento: DocumentoLegal): Promise<TextoLegalDto | null> {
    return this.legales.obtener(documento);
  }
}

export interface ActualizarLegalCommand {
  readonly documento: DocumentoLegal;
  readonly introduccion: ContentTranslatableInput;
  readonly secciones: readonly {
    readonly id: string;
    readonly titulo: ContentTranslatableInput;
    readonly cuerpo: ContentTranslatableInput;
  }[];
  readonly borrador: boolean;
  readonly expectedUpdatedAt: string | null;
  readonly requestId?: string;
}

export interface ActualizarLegalDeps {
  readonly legales: LegalesRepository;
  readonly revalidateContent: RevalidateContent;
  readonly translationService: TranslationService;
  readonly logger: Logger;
}

export class ActualizarLegalUseCase implements UseCase<ActualizarLegalCommand, TextoLegalDto> {
  constructor(private readonly deps: ActualizarLegalDeps) {}

  async execute(command: ActualizarLegalCommand): Promise<TextoLegalDto> {
    const { legales, revalidateContent, translationService, logger } = this.deps;
    const { documento, introduccion, secciones, borrador, expectedUpdatedAt, requestId } = command;

    // Se compara por id, no por posición: reordenar puntos no vuelve a traducirlos.
    const actual = await legales.obtener(documento);
    const previas = new Map(actual?.secciones.map((s) => [s.id, s]));
    const vacio = { es: '' };

    const traducidos = await translateContentFields(
      [
        {
          fieldPath: 'introduccion',
          input: introduccion,
          existing: actual?.introduccion ?? vacio,
        },
        ...secciones.flatMap((s, i) => [
          {
            fieldPath: `secciones[${i}].titulo`,
            input: s.titulo,
            existing: previas.get(s.id)?.titulo ?? vacio,
          },
          {
            fieldPath: `secciones[${i}].cuerpo`,
            input: s.cuerpo,
            existing: previas.get(s.id)?.cuerpo ?? vacio,
          },
        ]),
      ],
      { translationService, logger },
      requestId,
    );
    const campo = (ruta: string, original: ContentTranslatableInput) =>
      traducidos.get(ruta) ?? original;

    const guardado = await legales.guardar(
      documento,
      {
        introduccion: campo('introduccion', introduccion),
        secciones: secciones.map((s, i) => ({
          id: s.id,
          titulo: campo(`secciones[${i}].titulo`, s.titulo),
          cuerpo: campo(`secciones[${i}].cuerpo`, s.cuerpo),
        })),
        borrador,
      },
      expectedUpdatedAt,
    );
    await revalidateContent.revalidate('legales');
    return guardado;
  }
}
