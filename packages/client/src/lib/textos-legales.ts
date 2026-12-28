import type { Translatable } from '@jf/shared-types';
import type { Locale } from '@/i18n/config';

/**
 * Textos legales (US4.6). El sitio muestra lo guardado desde el panel; mientras nadie los edite,
 * el texto base de `messages/*.json` (`privacy`, `dataProcessing`, `terms`).
 *
 * Fecha del último cambio del texto base. Al cambiarlo se actualiza aquí; `textos-legales.test.ts`
 * lo recuerda. Los textos editados en el panel llevan la fecha de su último guardado.
 */
export const ACTUALIZACION_LEGAL = {
  privacy: '2026-12-06',
  dataProcessing: '2026-12-06',
  terms: '2026-12-06',
} as const;

export type TextoLegal = keyof typeof ACTUALIZACION_LEGAL;

/** Cada documento: su nombre en la API, su texto base, su ruta pública y cómo se llama en el panel. */
export const DOCUMENTOS_LEGALES = [
  { documento: 'terminos', base: 'terms', ruta: 'terms', nombre: 'Términos y Condiciones de Uso' },
  {
    documento: 'aviso-de-privacidad',
    base: 'privacy',
    ruta: 'privacy',
    nombre: 'Aviso de Privacidad',
  },
  {
    documento: 'politica-de-tratamiento-de-datos',
    base: 'dataProcessing',
    ruta: 'dataPolicy',
    nombre: 'Política de Tratamiento de Datos Personales',
  },
] as const satisfies readonly {
  documento: string;
  base: TextoLegal;
  ruta: string;
  nombre: string;
}[];

export type InfoLegal = (typeof DOCUMENTOS_LEGALES)[number];
export type DocumentoLegal = InfoLegal['documento'];

export const infoLegal = (documento: string): InfoLegal | undefined =>
  DOCUMENTOS_LEGALES.find((d) => d.documento === documento);

export interface ContenidoLegal {
  readonly introduccion: Translatable;
  readonly secciones: readonly {
    readonly id: string;
    /** Vacío si el punto no lleva título. */
    readonly titulo: Translatable;
    readonly cuerpo: Translatable;
  }[];
  readonly borrador: boolean;
  /** `null` en el texto base: todavía no hay documento guardado. */
  readonly updatedAt: string | null;
}

/** «6 de diciembre de 2026» / «December 6, 2026», del guardado o, en el texto base, de su fecha. */
export function fechaTextoLegal(
  texto: TextoLegal,
  locale: Locale,
  updatedAt: string | null = null,
): string {
  return new Intl.DateTimeFormat(locale === 'es' ? 'es-CO' : 'en-US', {
    dateStyle: 'long',
    timeZone: updatedAt ? 'America/Bogota' : 'UTC',
  }).format(new Date(updatedAt ?? ACTUALIZACION_LEGAL[texto]));
}

type Bloque =
  | { readonly tipo: 'parrafo'; readonly texto: string }
  | { readonly tipo: 'lista'; readonly items: readonly string[] };

/**
 * Texto plano → párrafos y listas: una línea en blanco separa párrafos y las líneas que empiezan
 * por `- ` (o `•`) forman una lista.
 */
export function bloquesDeTexto(texto: string): Bloque[] {
  const bloques: Bloque[] = [];
  for (const parte of texto.split(/\n\s*\n/)) {
    for (const linea of parte.split('\n')) {
      const limpia = linea.trim();
      if (!limpia) continue;
      const vineta = /^[-•]\s+(.+)$/.exec(limpia)?.[1];
      const ultimo = bloques.at(-1);
      if (vineta === undefined) bloques.push({ tipo: 'parrafo', texto: limpia });
      else if (ultimo?.tipo === 'lista')
        bloques[bloques.length - 1] = { tipo: 'lista', items: [...ultimo.items, vineta] };
      else bloques.push({ tipo: 'lista', items: [vineta] });
    }
  }
  return bloques;
}

/** Forma de `privacy`, `dataProcessing` y `terms` en `messages/*.json`. */
type TextoBase = Readonly<Record<string, string | PuntoBase>>;
interface PuntoBase {
  readonly title: string;
  readonly content?: string;
  readonly items?: readonly string[];
}
export interface MensajesLegales {
  readonly privacy: TextoBase;
  readonly dataProcessing: TextoBase;
  readonly terms: TextoBase;
  readonly legal: { readonly formStorageNotice: string };
}

const cuerpoBase = (punto: PuntoBase): string =>
  punto.items ? punto.items.map((item) => `- ${item}`).join('\n') : (punto.content ?? '');

const puntosBase = (texto: TextoBase): [string, PuntoBase][] =>
  Object.entries(texto).flatMap(([id, valor]) => (typeof valor === 'string' ? [] : [[id, valor]]));

const textoDe = (valor: string | PuntoBase | undefined): string =>
  typeof valor === 'string' ? valor : '';

/** Texto base de un documento, en la misma forma que lo guarda el panel. */
export function textoLegalBase(
  base: TextoLegal,
  es: MensajesLegales,
  en: MensajesLegales,
): ContenidoLegal {
  const puntosEn = new Map(puntosBase(en[base]));
  const secciones = puntosBase(es[base]).map(([id, punto]) => {
    const ingles = puntosEn.get(id);
    return {
      id,
      titulo: { es: punto.title, en: ingles?.title ?? '' },
      cuerpo: { es: cuerpoBase(punto), en: ingles ? cuerpoBase(ingles) : '' },
    };
  });
  // Los datos de los formularios no se almacenan (AC5.3.3): va antes del contacto, sin título.
  if (base === 'dataProcessing') {
    secciones.splice(-1, 0, {
      id: 'formularios',
      titulo: { es: '', en: '' },
      cuerpo: { es: es.legal.formStorageNotice, en: en.legal.formStorageNotice },
    });
  }
  return {
    introduccion: { es: textoDe(es[base].intro), en: textoDe(en[base].intro) },
    secciones,
    borrador: true,
    updatedAt: null,
  };
}
