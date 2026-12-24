import type {
  Condicion,
  EstadoPropiedad,
  Foto,
  Operacion,
  Panorama,
  TipoInmueble,
  Translatable,
  VideoYouTube,
  PuntoInteres,
} from '@jf/shared-types';

/**
 * Filtros del listado público de inmuebles (AC1.10.1).
 * `departamento` y `municipio` van juntos o ninguno (D24).
 * `destacada` con un solo valor, nunca ambos (D28).
 */
export interface FiltrosListadoPublico {
  readonly operacion: Operacion;
  readonly destacada: boolean;
  readonly tipo?: TipoInmueble;
  readonly departamento?: string;
  readonly municipio?: string;
  readonly precioMin?: number;
  readonly precioMax?: number;
  readonly cursor?: string;
  readonly limit?: number;
}

/**
 * Tarjeta de listado público (proyección ligera, AC7.4.1).
 * Tipo plano (DTO): sin depender de la entidad `Property` de Domain.
 */
export interface PropertyCardDto {
  readonly id: string;
  readonly codigo: string;
  readonly slug: string;
  readonly operacion: Operacion;
  readonly tipo: TipoInmueble;
  readonly titulo: { readonly es: string; readonly en?: string };
  readonly precio: number;
  readonly departamento: string;
  readonly municipio: string;
  readonly dormitorios?: number;
  readonly banos?: number;
  readonly areaConstruida?: number;
  readonly estrato?: number;
  /** Condición de la obra: filtro de frontend del catálogo (AC2.2.1). */
  readonly condicion?: Condicion;
  /** Área de lote, parqueaderos y amenidades: filtros de frontend del catálogo (AC2.2.1). */
  readonly areaLote?: number;
  readonly parqueaderos?: number;
  readonly amenidades?: readonly string[];
  readonly portada?: readonly { readonly clave: string; readonly ancho: number }[] | undefined;
  readonly destacada: boolean;
  readonly createdAt: string;
}

/** Resultado paginado del listado público (AC1.10.2). */
export interface ListadoPublicoResult {
  readonly items: readonly PropertyCardDto[];
  readonly nextCursor: string | undefined;
}

export type EstadoVisiblePropiedad = Extract<EstadoPropiedad, 'ACTIVE' | 'HIDDEN'>;

/**
 * Filtros del listado administrativo. Los tres arrays llegan ya resueltos y no vacíos
 * y se aplican siempre como `in`, de modo que la consulta reutiliza el índice compuesto
 * `status, operacion, destacada, createdAt, __name__` sin exigir índices nuevos.
 */
export interface FiltrosListadoAdmin {
  readonly status: readonly EstadoPropiedad[];
  readonly operacion: readonly Operacion[];
  readonly destacada: readonly boolean[];
  readonly cursor?: string;
  readonly limit?: number;
}

/** Fila del listado administrativo. */
export interface AdminPropertyListItemDto {
  readonly id: string;
  readonly codigo: string;
  readonly slug: string;
  readonly titulo: { readonly es: string; readonly en?: string };
  readonly operacion: Operacion;
  readonly status: EstadoPropiedad;
  readonly destacada: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly expiresAt?: string;
}

/** Resultado paginado del listado administrativo. */
export interface ListadoAdminResult {
  readonly items: readonly AdminPropertyListItemDto[];
  readonly nextCursor: string | undefined;
}

/** DTO de entrada para campos traducibles (es, en?, autoTranslate?, enPendiente?). */
export interface TranslatableInputDto {
  readonly es: string;
  readonly en?: string;
  readonly autoTranslate?: boolean;
  /**
   * Solo lo fija el paso de traducción de la capa de aplicación (AC0.5.5, AC0.5.11) para que el
   * repositorio lo persista. Presentación nunca lo copia del cuerpo de la petición (AC0.5.10).
   */
  readonly enPendiente?: boolean;
}

/** Inmueble completo (DTO plano). Coincide con la forma de `Property` de Domain. */
export interface PropertyDto {
  readonly id: string;
  readonly codigo: string;
  readonly slug: string;
  readonly status: EstadoPropiedad;
  readonly operacion: Operacion;
  readonly tipo: TipoInmueble;
  readonly titulo: Translatable;
  readonly descripcion?: Translatable;
  readonly precio: number;
  readonly departamento: string;
  readonly municipio: string;
  /** Enlace de Google Maps que abre el pin de la ficha (AC2.4.12). */
  readonly enlaceMapa?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly fechaPublicacion?: string;
  readonly destacada: boolean;
  readonly estrato?: number;
  readonly predial?: number;
  readonly administracion?: number;
  readonly acabados?: Translatable;
  readonly antiguedad?: string;
  readonly condicion?: Condicion;
  readonly areaConstruida?: number;
  readonly areaLote?: number;
  readonly dormitorios?: number;
  readonly banos?: number;
  readonly parqueaderos?: number;
  readonly deposito?: number;
  readonly amenidades?: readonly string[];
  readonly puntosInteres?: readonly PuntoInteres[];
  readonly fotos?: readonly Foto[];
  readonly videos?: readonly VideoYouTube[];
  readonly panoramas?: readonly Panorama[];
  readonly proyecto?: {
    readonly etapa?: Translatable;
    readonly fechaEntregaEstimada?: string;
    readonly unidadesDisponibles?: number;
  };
}

/** Resultado de obtener un inmueble por id o slug. */
export interface ObtenerPropertyResult {
  readonly property: PropertyDto;
  readonly esPublico: boolean;
}

/** DTO de entrada para crear un inmueble. */
export interface CrearPropertyInputDto {
  readonly operacion: Operacion;
  readonly tipo: TipoInmueble;
  readonly titulo: TranslatableInputDto;
  readonly descripcion?: TranslatableInputDto;
  readonly precio: number;
  readonly departamento: string;
  readonly municipio: string;
  readonly enlaceMapa?: string;
  readonly estrato?: number;
  readonly predial?: number;
  readonly administracion?: number;
  readonly acabados?: TranslatableInputDto;
  readonly antiguedad?: string;
  readonly condicion?: Condicion;
  readonly areaConstruida?: number;
  readonly areaLote?: number;
  readonly dormitorios?: number;
  readonly banos?: number;
  readonly parqueaderos?: number;
  readonly deposito?: number;
  readonly amenidades?: readonly string[];
  readonly puntosInteres?: readonly PuntoInteres[];
  readonly fotos?: readonly Foto[];
  readonly videos?: readonly VideoYouTube[];
  readonly panoramas?: readonly Panorama[];
  readonly destacada?: boolean;
  readonly fechaPublicacion?: string;
  readonly proyecto?: {
    readonly etapa?: TranslatableInputDto;
    readonly fechaEntregaEstimada?: string;
    readonly unidadesDisponibles?: number;
  };
}

/**
 * DTO de entrada para actualizar un inmueble. En los opcionales sin traducción, `null` borra el
 * dato guardado (AC4.1.13); omitirlo lo deja como está.
 */
export interface ActualizarPropertyInputDto {
  readonly operacion?: Operacion;
  readonly tipo?: TipoInmueble;
  readonly titulo?: TranslatableInputDto;
  readonly descripcion?: TranslatableInputDto;
  readonly precio?: number;
  readonly departamento?: string;
  readonly municipio?: string;
  readonly enlaceMapa?: string | null;
  readonly estrato?: number | null;
  readonly predial?: number | null;
  readonly administracion?: number | null;
  readonly acabados?: TranslatableInputDto;
  readonly antiguedad?: string | null;
  readonly condicion?: Condicion | null;
  readonly areaConstruida?: number | null;
  readonly areaLote?: number | null;
  readonly dormitorios?: number | null;
  readonly banos?: number | null;
  readonly parqueaderos?: number | null;
  readonly deposito?: number | null;
  readonly amenidades?: readonly string[];
  readonly puntosInteres?: readonly PuntoInteres[];
  readonly fotos?: readonly Foto[];
  readonly videos?: readonly VideoYouTube[];
  readonly panoramas?: readonly Panorama[];
  readonly destacada?: boolean;
  readonly proyecto?: {
    readonly etapa?: TranslatableInputDto;
    readonly fechaEntregaEstimada?: string;
    readonly unidadesDisponibles?: number;
  };
  /** updatedAt esperado para control de concurrencia optimista. */
  readonly expectedUpdatedAt?: string;
}

/** Resultado de crear un inmueble. */
export interface CrearPropertyResult {
  readonly property: PropertyDto;
}

/** Resultado de actualizar un inmueble. */
export interface ActualizarPropertyResult {
  readonly property: PropertyDto;
}

export interface PropertyUpdateOptions {
  readonly expectedUpdatedAt?: string;
  /** Verifica la fusión de cada intento después de las guardias y antes de escribir, sin E/S. */
  readonly validateCandidate?: (property: PropertyDto) => undefined;
}

/** Resultado de activar un inmueble. */
export interface ActivarPropertyResult {
  readonly property: PropertyDto;
  readonly primeraActivacion: boolean;
  readonly fechaPublicacion: string;
}

/** Resultado de ocultar un inmueble. */
export interface OcultarPropertyResult {
  readonly property: PropertyDto;
}

/** Resultado de soft delete de un inmueble. */
export interface EliminarPropertyResult {
  readonly property: PropertyDto;
}

export interface RestaurarPropertyResult {
  readonly property: PropertyDto;
}

export interface PropertyTransitionLock {
  readonly id: string;
  readonly lockToken: string;
  readonly lockExpiresAtMs: number;
  readonly property: PropertyDto;
  readonly expiresAt?: string;
}

export interface SoftDeleteOptions {
  readonly lockToken: string;
  readonly fijarExpiracion: boolean;
}

/** Capacidad interna de transición; después de adquirir, usar solo el id canónico devuelto. */
export interface PropertyTransitionRepository {
  readonly acquireTransitionLock: (idOrSlug: string) => Promise<PropertyTransitionLock>;
  readonly enterTransitionMedia: (id: string, lockToken: string) => Promise<void>;
  readonly retirarExpiracion: (id: string, lockToken: string) => Promise<void>;
  /** Devuelve false si el token no es titular o si la fase media venció y requiere conciliación. */
  readonly releaseTransitionLock: (id: string, lockToken: string) => Promise<boolean>;
  readonly softDelete: (id: string, options: SoftDeleteOptions) => Promise<EliminarPropertyResult>;
  readonly restore: (
    id: string,
    options: { readonly lockToken: string },
  ) => Promise<RestaurarPropertyResult>;
}

/** Puerto de persistencia de inmuebles. Implementado por Firestore. */
export interface PropertiesRepository {
  readonly create: (input: CrearPropertyInputDto) => Promise<CrearPropertyResult>;
  readonly findByIdOrSlug: (
    idOrSlug: string,
    esPublico: boolean,
    includeHidden?: boolean,
  ) => Promise<ObtenerPropertyResult | null>;
  readonly listPublico: (filtros: FiltrosListadoPublico) => Promise<ListadoPublicoResult>;
  readonly listAdmin: (filtros: FiltrosListadoAdmin) => Promise<ListadoAdminResult>;
  readonly getFeatured: () => Promise<readonly PropertyCardDto[]>;
  readonly update: (
    idOrSlug: string,
    input: ActualizarPropertyInputDto,
    options?: PropertyUpdateOptions,
  ) => Promise<ActualizarPropertyResult>;
  readonly activate: (idOrSlug: string) => Promise<ActivarPropertyResult>;
  readonly hide: (idOrSlug: string) => Promise<OcultarPropertyResult>;
}
