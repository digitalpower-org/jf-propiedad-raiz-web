import type { Condicion, Operacion } from '@jf/shared-types';
import type { PropertyListParams } from '@/lib/api-catalog';

/**
 * Filtros del catálogo (US2.2). La URL es la única fuente de verdad (AC2.2.2).
 * Base de datos (D9/D28): tipo (un solo valor), ubicación (departamento + municipio juntos) y
 * rango de precio. Frontend: condición de la obra, dormitorios, baños, área construida, área de
 * lote, estrato, parqueaderos y amenidades (AC2.2.1).
 */
export interface PropertyFilters {
  tipo?: string | undefined;
  departamento?: string | undefined;
  municipio?: string | undefined;
  precioMin?: number | undefined;
  precioMax?: number | undefined;
  /** Condición de la obra (AC1.7.12): un solo valor del catálogo. */
  condicion?: string | undefined;
  dormitorios?: string | undefined;
  banos?: string | undefined;
  areaMin?: string | undefined;
  areaLoteMin?: string | undefined;
  estrato?: string | undefined;
  parqueaderos?: string | undefined;
  /** Amenidades separadas por coma en la URL («PISCINA,GIMNASIO»). */
  amenidades?: string | undefined;
}

export const TIPOS_INMUEBLE_CATALOGO = [
  { value: 'CASA', label: { es: 'Casa', en: 'House' } },
  { value: 'APARTAMENTO', label: { es: 'Apartamento', en: 'Apartment' } },
  { value: 'LOTE_CAMPESTRE', label: { es: 'Lote Campestre', en: 'Country Lot' } },
  { value: 'LOTE_URBANO', label: { es: 'Lote Urbano', en: 'Urban Lot' } },
  { value: 'FINCA', label: { es: 'Finca', en: 'Farm' } },
  { value: 'LOCAL_COMERCIAL', label: { es: 'Local Comercial', en: 'Commercial Space' } },
  { value: 'BODEGA', label: { es: 'Bodega', en: 'Warehouse' } },
  { value: 'OFICINA', label: { es: 'Oficina', en: 'Office' } },
] as const;

/**
 * Condición de la obra (`Condicion` en shared-types, AC1.7.12), en el orden en que avanza una
 * obra. Obra negra: estructura sin acabados; obra gris: con muros y redes, sin acabados finales.
 */
export const CONDICIONES_CATALOGO = [
  { value: 'OBRA_NEGRA', label: { es: 'Obra negra', en: 'Shell construction' } },
  { value: 'OBRA_GRIS', label: { es: 'Obra gris', en: 'Unfinished interior' } },
  { value: 'A_ESTRENAR', label: { es: 'A estrenar', en: 'Brand new' } },
  { value: 'USADO', label: { es: 'Usado', en: 'Pre-owned' } },
] as const satisfies readonly { value: Condicion; label: { es: string; en: string } }[];

/** Nadie alquila una obra negra o gris: con `ALQUILER` el backend solo admite estas dos. */
const CONDICIONES_ALQUILER: readonly Condicion[] = ['A_ESTRENAR', 'USADO'];

/**
 * Condiciones que tienen sentido para una operación: las cuatro en venta, dos en alquiler y
 * ninguna en proyectos sobre planos (aún no se pueden visitar).
 */
export function condicionesDe(operacion: Operacion | '') {
  if (operacion === 'PROYECTO_SOBRE_PLANOS') return [];
  if (operacion === 'ALQUILER')
    return CONDICIONES_CATALOGO.filter((c) => CONDICIONES_ALQUILER.includes(c.value));
  return [...CONDICIONES_CATALOGO];
}

/** Valor de la URL o del backend → condición del catálogo; cualquier otro dato se descarta. */
export function leerCondicion(valor: string | undefined): Condicion | undefined {
  return CONDICIONES_CATALOGO.find((c) => c.value === valor)?.value;
}

/** Nombre visible de la condición en el idioma de la página. */
export function etiquetaCondicion(condicion: Condicion, locale: 'es' | 'en'): string {
  return CONDICIONES_CATALOGO.find((c) => c.value === condicion)?.label[locale] ?? condicion;
}

/** Catálogo cerrado de amenidades (`Amenidad` en shared-types). */
export const AMENIDADES_CATALOGO = [
  { value: 'PISCINA', label: { es: 'Piscina', en: 'Pool' } },
  { value: 'CANCHA', label: { es: 'Cancha', en: 'Sports court' } },
  { value: 'GIMNASIO', label: { es: 'Gimnasio', en: 'Gym' } },
] as const;

export type AmenidadCatalogo = (typeof AMENIDADES_CATALOGO)[number]['value'];

/**
 * Lista de amenidades de la URL: solo valores del catálogo, sin repetidos y en el orden del
 * catálogo, para que dos URLs con las mismas amenidades den el mismo resultado.
 */
export function leerAmenidades(valor: string | undefined): AmenidadCatalogo[] {
  const pedidas = new Set((valor ?? '').split(',').map((a) => a.trim()));
  return AMENIDADES_CATALOGO.map((a) => a.value).filter((a) => pedidas.has(a));
}

const TIPOS_VALIDOS: readonly string[] = TIPOS_INMUEBLE_CATALOGO.map((tipo) => tipo.value);

/**
 * Lee los filtros de la URL. `tipo` admite un solo valor: si llega una lista
 * («CASA,FINCA», de enlaces antiguos) se conserva el primero, y si no es un tipo conocido se descarta.
 */
export function leerFiltrosDeUrl(params: URLSearchParams): PropertyFilters {
  const texto = (clave: string) => params.get(clave) || undefined;
  const numero = (clave: string) => {
    const valor = params.get(clave);
    return valor ? Number(valor) : undefined;
  };
  const primerTipo = params.get('tipo')?.split(',')[0]?.trim();

  return {
    tipo: primerTipo && TIPOS_VALIDOS.includes(primerTipo) ? primerTipo : undefined,
    departamento: texto('departamento'),
    municipio: texto('municipio'),
    precioMin: numero('precioMin'),
    precioMax: numero('precioMax'),
    condicion: leerCondicion(texto('condicion')),
    dormitorios: texto('dormitorios'),
    banos: texto('banos'),
    areaMin: texto('areaMin'),
    areaLoteMin: texto('areaLoteMin'),
    estrato: texto('estrato'),
    parqueaderos: texto('parqueaderos'),
    amenidades: leerAmenidades(texto('amenidades')).join(',') || undefined,
  };
}

export interface ErroresFiltros {
  /** departamento y municipio deben ir juntos o ninguno (D24). */
  readonly ubicacion: boolean;
  /** `formato`: no es un entero no negativo; `rango`: el mínimo supera al máximo. */
  readonly precio: 'formato' | 'rango' | null;
}

/** Combinaciones que el backend rechazaría con 400 (AC2.2.3): se impiden antes de pedir. */
export function validarFiltros(
  filtros: Pick<PropertyFilters, 'departamento' | 'municipio' | 'precioMin' | 'precioMax'>,
): ErroresFiltros {
  const { precioMin, precioMax } = filtros;
  const ubicacion = Boolean(filtros.departamento) !== Boolean(filtros.municipio);
  const formatoInvalido = [precioMin, precioMax].some(
    (valor) => valor !== undefined && (!Number.isInteger(valor) || valor < 0),
  );
  const rangoInvalido =
    !formatoInvalido && precioMin !== undefined && precioMax !== undefined && precioMin > precioMax;

  return { ubicacion, precio: formatoInvalido ? 'formato' : rangoInvalido ? 'rango' : null };
}

/**
 * Escala del control de precio según la operación: la venta se mueve en cientos de millones y el
 * alquiler en millones al mes. El extremo derecho significa «sin tope» (no se envía `precioMax`).
 */
export const RANGO_PRECIO: Readonly<
  Record<
    'VENTA' | 'ALQUILER' | 'PROYECTO_SOBRE_PLANOS',
    { readonly max: number; readonly paso: number }
  >
> = {
  VENTA: { max: 3_000_000_000, paso: 10_000_000 },
  PROYECTO_SOBRE_PLANOS: { max: 3_000_000_000, paso: 10_000_000 },
  ALQUILER: { max: 20_000_000, paso: 100_000 },
};

/** Precio abreviado en millones: «$ 450 M», «$ 1.200 M», «$ 2,5 M» (en: «$1,200M»). */
export function precioCorto(valor: number, locale: 'es' | 'en'): string {
  const millones = new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US', {
    maximumFractionDigits: 1,
  }).format(valor / 1_000_000);
  return locale === 'es' ? `$ ${millones} M` : `$${millones}M`;
}

export function tieneErrores(errores: ErroresFiltros): boolean {
  return errores.ubicacion || errores.precio !== null;
}

/** El backend exige precioMin y precioMax juntos y enteros positivos: se completa el que falta. */
const PRECIO_MINIMO_API = 1;
const PRECIO_MAXIMO_API = 1_000_000_000_000;

/**
 * Parámetros que sí viajan a la API: solo los de base de datos y solo si son válidos.
 * Los de frontend (dormitorios, baños, áreas, estrato, parqueaderos, amenidades) nunca llegan al
 * backend (D9).
 */
export function filtrosParaApi(filtros: PropertyFilters): Partial<PropertyListParams> {
  const errores = validarFiltros(filtros);
  const precioActivo = errores.precio === null && Boolean(filtros.precioMin || filtros.precioMax);
  return {
    ...(filtros.tipo ? { tipo: filtros.tipo } : {}),
    ...(!errores.ubicacion && filtros.departamento && filtros.municipio
      ? { departamento: filtros.departamento, municipio: filtros.municipio }
      : {}),
    ...(precioActivo
      ? {
          precioMin: filtros.precioMin || PRECIO_MINIMO_API,
          precioMax: filtros.precioMax || PRECIO_MAXIMO_API,
        }
      : {}),
  };
}

/** Filtros de frontend ya interpretados como números; `undefined` = filtro inactivo. */
export interface FiltrosFrontend {
  /** Condición exacta (AC1.7.12). */
  readonly condicion?: Condicion | undefined;
  readonly dormitorios?: number | undefined;
  readonly banos?: number | undefined;
  readonly areaMin?: number | undefined;
  readonly areaLoteMin?: number | undefined;
  readonly estrato?: number | undefined;
  readonly parqueaderos?: number | undefined;
  /** Amenidades que la tarjeta debe tener todas; `undefined` si no se pidió ninguna. */
  readonly amenidades?: readonly AmenidadCatalogo[] | undefined;
}

/** Lo que hace falta de una tarjeta para filtrarla en el navegador. */
export interface TarjetaFiltrable {
  readonly condicion?: Condicion | undefined;
  readonly dormitorios?: number | undefined;
  readonly banos?: number | undefined;
  readonly areaConstruida?: number | undefined;
  readonly areaLote?: number | undefined;
  readonly estrato?: number | undefined;
  readonly parqueaderos?: number | undefined;
  readonly amenidades?: readonly string[] | undefined;
}

const positivo = (valor: string | undefined): number | undefined => {
  if (!valor) return undefined;
  const numero = Number(valor);
  return Number.isFinite(numero) && numero > 0 ? numero : undefined;
};

/** Interpreta los filtros de frontend de la URL; un valor que no sea un número válido se ignora. */
export function leerFiltrosFrontend(
  filtros: Pick<
    PropertyFilters,
    | 'condicion'
    | 'dormitorios'
    | 'banos'
    | 'areaMin'
    | 'areaLoteMin'
    | 'estrato'
    | 'parqueaderos'
    | 'amenidades'
  >,
): FiltrosFrontend {
  const estrato = positivo(filtros.estrato);
  const amenidades = leerAmenidades(filtros.amenidades);
  return {
    condicion: leerCondicion(filtros.condicion),
    dormitorios: positivo(filtros.dormitorios),
    banos: positivo(filtros.banos),
    areaMin: positivo(filtros.areaMin),
    areaLoteMin: positivo(filtros.areaLoteMin),
    estrato:
      estrato !== undefined && Number.isInteger(estrato) && estrato <= 6 ? estrato : undefined,
    parqueaderos: positivo(filtros.parqueaderos),
    amenidades: amenidades.length > 0 ? amenidades : undefined,
  };
}

export function hayFiltrosFrontend(filtros: FiltrosFrontend): boolean {
  return Object.values(filtros).some((valor) => valor !== undefined);
}

/** Un filtro «mínimo» inactivo se cumple siempre; activo, exige el dato y que lo alcance. */
const alcanza = (valor: number | undefined, minimo: number | undefined): boolean =>
  minimo === undefined || (valor !== undefined && valor >= minimo);

/**
 * Filtra en el navegador las tarjetas ya cargadas (D9, AC2.2.5). Dormitorios, baños, áreas y
 * parqueaderos son «mínimo»; la condición y el estrato son exactos; las amenidades pedidas deben
 * estar todas.
 * Una tarjeta sin ese dato no cumple un filtro activo.
 */
export function filtrarEnNavegador<T extends TarjetaFiltrable>(
  tarjetas: readonly T[],
  filtros: FiltrosFrontend,
): T[] {
  const { condicion, estrato, amenidades } = filtros;
  return tarjetas.filter(
    (tarjeta) =>
      (condicion === undefined || tarjeta.condicion === condicion) &&
      alcanza(tarjeta.dormitorios, filtros.dormitorios) &&
      alcanza(tarjeta.banos, filtros.banos) &&
      alcanza(tarjeta.areaConstruida, filtros.areaMin) &&
      alcanza(tarjeta.areaLote, filtros.areaLoteMin) &&
      alcanza(tarjeta.parqueaderos, filtros.parqueaderos) &&
      (estrato === undefined || tarjeta.estrato === estrato) &&
      (amenidades === undefined ||
        amenidades.every((amenidad) => tarjeta.amenidades?.includes(amenidad) === true)),
  );
}
