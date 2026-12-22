import type { PropertyListParams } from './api-catalog';
import { conNotaDeIdioma } from './whatsapp-mensajes';
import {
  AMENIDADES_CATALOGO,
  etiquetaCondicion,
  TIPOS_INMUEBLE_CATALOGO,
  type FiltrosFrontend,
} from './catalog-filters';

// US2.2 / AC2.2.10: texto legible de los filtros activos, para el mensaje de WhatsApp del estado
// vacío. Funciones puras: sin i18n de React, el idioma llega como argumento.

type Idioma = 'es' | 'en';

const miles = (valor: number, separador: string) =>
  String(valor).replace(/\B(?=(\d{3})+(?!\d))/g, separador);

function resumenPrecio(min: number | undefined, max: number | undefined, idioma: Idioma) {
  const sep = idioma === 'es' ? '.' : ',';
  const desde = min === undefined ? undefined : miles(min, sep);
  const hasta = max === undefined ? undefined : miles(max, sep);
  if (desde !== undefined && hasta !== undefined) {
    return idioma === 'es'
      ? `precio entre ${desde} y ${hasta} COP`
      : `price between COP ${desde} and ${hasta}`;
  }
  if (desde !== undefined) {
    return idioma === 'es' ? `precio desde ${desde} COP` : `price from COP ${desde}`;
  }
  if (hasta !== undefined) {
    return idioma === 'es' ? `precio hasta ${hasta} COP` : `price up to COP ${hasta}`;
  }
  return undefined;
}

function resumenAmenidades(amenidades: FiltrosFrontend['amenidades'], idioma: Idioma) {
  if (amenidades === undefined) return undefined;
  const nombres = AMENIDADES_CATALOGO.filter((a) => amenidades.includes(a.value)).map((a) =>
    a.label[idioma].toLowerCase(),
  );
  return idioma === 'es' ? `con ${nombres.join(' y ')}` : `with ${nombres.join(' and ')}`;
}

/**
 * Orden fijo: tipo, condición, ubicación, precio, dormitorios, baños, área construida, área de lote,
 * estrato, parqueaderos y amenidades. Sin filtros: ''.
 */
export function resumirFiltros(
  filtros: Partial<PropertyListParams>,
  frontend: FiltrosFrontend,
  idioma: Idioma,
): string {
  const es = idioma === 'es';
  const tipo = TIPOS_INMUEBLE_CATALOGO.find((t) => t.value === filtros.tipo)?.label[idioma];
  const { municipio, departamento } = filtros;
  const ubicacion = municipio && departamento ? `${municipio} (${departamento})` : municipio;

  const partes = [
    tipo,
    frontend.condicion === undefined
      ? undefined
      : etiquetaCondicion(frontend.condicion, idioma).toLowerCase(),
    ubicacion ?? departamento,
    resumenPrecio(filtros.precioMin, filtros.precioMax, idioma),
    frontend.dormitorios === undefined
      ? undefined
      : es
        ? `mín. ${frontend.dormitorios} dormitorios`
        : `min. ${frontend.dormitorios} bedrooms`,
    frontend.banos === undefined
      ? undefined
      : es
        ? `mín. ${frontend.banos} baños`
        : `min. ${frontend.banos} bathrooms`,
    frontend.areaMin === undefined
      ? undefined
      : es
        ? `área mín. ${frontend.areaMin} m²`
        : `min. area ${frontend.areaMin} m²`,
    frontend.areaLoteMin === undefined
      ? undefined
      : es
        ? `lote mín. ${frontend.areaLoteMin} m²`
        : `min. lot ${frontend.areaLoteMin} m²`,
    frontend.estrato === undefined
      ? undefined
      : es
        ? `estrato ${frontend.estrato}`
        : `stratum ${frontend.estrato}`,
    frontend.parqueaderos === undefined
      ? undefined
      : es
        ? `mín. ${frontend.parqueaderos} parqueaderos`
        : `min. ${frontend.parqueaderos} parking spaces`,
    resumenAmenidades(frontend.amenidades, idioma),
  ];
  return partes.filter((parte): parte is string => Boolean(parte)).join(', ');
}

/**
 * Mensaje prediseñado de WhatsApp para un listado sin resultados (AC2.2.10). Siempre en español
 * (`resumen` debe venir de `resumirFiltros(..., 'es')`); `idioma` es el del visitante y, si es
 * inglés, añade la nota de idioma (`whatsapp-mensajes.ts`).
 */
export function mensajeSinResultados(resumen: string, idioma: Idioma): string {
  const mensaje = resumen
    ? `Hola, busco un inmueble con estos criterios: ${resumen}. No lo encontré en el catálogo, ¿me pueden ayudar?`
    : 'Hola, no encontré el inmueble que busco en el catálogo. ¿Me pueden ayudar?';
  return conNotaDeIdioma(mensaje, idioma);
}

/**
 * URL de WhatsApp del estado vacío (AC2.2.10). Sin número configurado no hay enlace, y por tanto
 * no hay botón. `construir` es el constructor de la URL (buildWhatsAppUrl): se inyecta para poder
 * probar esta decisión sin depender de la variable de entorno.
 */
export function urlWhatsAppSinResultados(
  numero: string | null,
  resumen: string,
  idioma: Idioma,
  construir: (parametros: { readonly number: string; readonly message: string }) => string,
): string | null {
  if (!numero) return null;
  return construir({ number: numero, message: mensajeSinResultados(resumen, idioma) });
}
