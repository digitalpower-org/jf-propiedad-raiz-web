/**
 * Carga de diccionarios, un idioma a la vez (AC7.2.4).
 *
 * El mapa de loaders usa `import()` por idioma: el bundler genera un chunk por
 * archivo y solo se descarga el del idioma activo. Nunca importar `es.json` y
 * `en.json` estáticamente en el mismo módulo, porque ambos entrarían en el
 * grafo del cliente.
 *
 * `server-only` hace fallar la compilación si alguien importa esto desde un
 * componente de cliente.
 */

import 'server-only';

import type { Locale } from './config';
import type es from '../../messages/es.json';

/** Contrato de los diccionarios: `en.json` debe tener las mismas claves. */
export type Messages = typeof es;

const loaders: Record<Locale, () => Promise<{ default: Messages }>> = {
  es: () => import('../../messages/es.json'),
  en: () => import('../../messages/en.json'),
};

export async function loadMessages(locale: Locale): Promise<Messages> {
  const { default: messages } = await loaders[locale]();
  return messages;
}

/**
 * Namespaces que solo leen páginas de servidor con `getTranslations` (textos legales, SEO y 404). No se
 * mandan al navegador: son la mitad del diccionario y agrandaban el HTML de todas las páginas
 * (LCP de la ficha, AC7.2.1). Si un componente de cliente llega a necesitar uno, se saca de aquí;
 * `messages.cliente.test.ts` lo detecta.
 */
export const SOLO_SERVIDOR = [
  'privacy',
  'terms',
  'dataProcessing',
  'legal',
  'seo',
  'notFound',
] as const;

type SoloServidor = (typeof SOLO_SERVIDOR)[number];

/** El diccionario que recibe `NextIntlClientProvider`: todo menos {@link SOLO_SERVIDOR}. */
export function mensajesDelCliente(messages: Messages): Omit<Messages, SoloServidor> {
  const cliente: Partial<Messages> = { ...messages };
  for (const namespace of SOLO_SERVIDOR) delete cliente[namespace];
  return cliente as Omit<Messages, SoloServidor>;
}
