/**
 * Mensajes prediseñados de WhatsApp.
 *
 * Quien los recibe en JF Propiedad Raíz lee solo español, así que se escriben siempre en español,
 * también cuando el visitante navega en inglés. En ese caso se añade al final una nota para que
 * sepa que quizá debe responder en inglés. Por eso estos textos no viven en `messages/*.json`:
 * no dependen del idioma del sitio.
 */

export type IdiomaVisitante = 'es' | 'en';

export const NOTA_VISITANTE_EN_INGLES =
  '[Este visitante escribió desde la versión en inglés del sitio; es posible que no hable español]';

export const MENSAJE_WHATSAPP_GENERAL =
  'Hola, me interesa un inmueble. ¿Podrían darme más información?';

export const MENSAJE_WHATSAPP_SERVICIOS = 'Hola, me gustaría más información sobre sus servicios.';

/** Añade la nota de idioma cuando el visitante está en la versión en inglés. */
export function conNotaDeIdioma(mensaje: string, idioma: IdiomaVisitante): string {
  return idioma === 'en' ? `${mensaje}\n\n${NOTA_VISITANTE_EN_INGLES}` : mensaje;
}

export function mensajeWhatsAppGeneral(idioma: IdiomaVisitante): string {
  return conNotaDeIdioma(MENSAJE_WHATSAPP_GENERAL, idioma);
}

export function mensajeWhatsAppServicios(idioma: IdiomaVisitante): string {
  return conNotaDeIdioma(MENSAJE_WHATSAPP_SERVICIOS, idioma);
}

/** `titulo` debe ir en español: es el que reconoce quien recibe el mensaje. */
export function mensajeWhatsAppInmueble(
  inmueble: { readonly codigo: string; readonly tituloEs: string },
  idioma: IdiomaVisitante,
): string {
  const titulo = inmueble.tituloEs.trim();
  const referencia = titulo ? `${inmueble.codigo} - ${titulo}` : inmueble.codigo;
  return conNotaDeIdioma(
    `Hola, me interesa el inmueble ${referencia}. ¿Podrían darme más información?`,
    idioma,
  );
}

/** `tituloEs` debe ir en español: es el que reconoce quien recibe el mensaje. */
export function mensajeWhatsAppCotizarServicio(tituloEs: string, idioma: IdiomaVisitante): string {
  return conNotaDeIdioma(`Hola, quiero cotizar el servicio ${tituloEs.trim()}.`, idioma);
}
