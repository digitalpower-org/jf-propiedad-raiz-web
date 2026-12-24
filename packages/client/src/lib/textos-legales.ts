import type { Locale } from '@/i18n/config';

/**
 * Fecha del último cambio de los textos legales (`messages/*.json`: `privacy`, `dataProcessing`,
 * `terms`). Al cambiar un texto se actualiza su fecha aquí; `textos-legales.test.ts` lo recuerda.
 */
export const ACTUALIZACION_LEGAL = {
  privacy: '2026-12-06',
  dataProcessing: '2026-12-06',
  terms: '2026-12-06',
} as const;

export type TextoLegal = keyof typeof ACTUALIZACION_LEGAL;

/** «6 de diciembre de 2026» / «December 6, 2026». */
export function fechaTextoLegal(texto: TextoLegal, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'es' ? 'es-CO' : 'en-US', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(ACTUALIZACION_LEGAL[texto]));
}
