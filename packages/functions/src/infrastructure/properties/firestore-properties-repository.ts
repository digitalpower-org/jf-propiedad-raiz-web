import type { Firestore } from 'firebase-admin/firestore';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { z } from 'zod';

import type { PropertiesRepository } from '../../application/ports/properties-repository';
import type {
  AdminPropertyListItemDto,
  CrearPropertyResult,
  FiltrosListadoAdmin,
  FiltrosListadoPublico,
  ListadoAdminResult,
  ListadoPublicoResult,
  ObtenerPropertyResult,
  PropertyTransitionRepository,
  PropertyCardDto,
  PropertyDto,
  PropertyUpdateOptions,
  ActualizarPropertyInputDto,
  CrearPropertyInputDto,
  TranslatableInputDto,
} from '../../application/ports/properties-repository';
import type { EstadoPropiedad, PuntoInteres, Translatable } from '@jf/shared-types';

import { errorCode } from '../../domain/errors/errorCatalog';
import { CONDICIONES, type Condicion } from '../../domain/value-objects/condicion';
import { esEnlaceGoogleMaps } from '../../domain/value-objects/enlace-mapa';
import { ApiError } from '../../domain/errors/api-error';
import { slugify } from '../../domain/value-objects/slug';
import {
  createFirestorePropertyTransitions,
  exigirPropiedadEditable,
} from './firestore-property-transitions';

const CODIGOS_SECUENCIALES = 'counters';
const DOC_CODIGO_PROPIEDAD = 'property';

/** Datos opcionales sin traducción que el editor puede dejar vacíos (AC4.1.13). */
const CAMPOS_BORRABLES = [
  'enlaceMapa',
  'estrato',
  'predial',
  'administracion',
  'antiguedad',
  'condicion',
  'areaConstruida',
  'areaLote',
  'dormitorios',
  'banos',
  'parqueaderos',
  'deposito',
] as const satisfies readonly (keyof ActualizarPropertyInputDto)[];

const MedioSchema = z.object({
  derivados: z
    .array(
      z.object({
        clave: z.string().min(1),
        ancho: z.number().int().positive(),
      }),
    )
    .nonempty(),
});

const MediosSchema = z.object({
  fotos: z.array(MedioSchema).optional(),
  videos: z.array(z.string()).optional(),
  panoramas: z.array(MedioSchema).optional(),
});

function validarMedios(input: { fotos?: unknown; videos?: unknown; panoramas?: unknown }): void {
  MediosSchema.parse(input);
}

/**
 * Mapea un campo traducible del documento a Translatable preservando
 * autoTranslate y enPendiente. Si enPendiente no está almacenado, lo computa:
 * enPendiente = autoTranslate === true && !en
 */
function mapTranslatable(data: unknown): Translatable {
  const d = data as Record<string, unknown> | undefined;
  if (!d) return { es: '' };
  const autoTranslate = d.autoTranslate as boolean | undefined;
  const en = d.en as string | undefined;
  const storedEnPendiente = d.enPendiente as boolean | undefined;
  return {
    es: String(d.es ?? ''),
    en,
    autoTranslate,
    enPendiente: storedEnPendiente ?? (autoTranslate === true && !en),
  };
}

/**
 * Mapea un array de puntos de interés preservando la estructura completa.
 */
function mapPuntosInteres(data: unknown): readonly PuntoInteres[] | undefined {
  if (!Array.isArray(data)) return undefined;
  return data.map((p) => {
    const pi = p as Record<string, unknown>;
    return {
      categoria: pi.categoria as import('@jf/shared-types').PuntoInteresCategoria | undefined,
      etiqueta: mapTranslatable(pi.etiqueta),
    };
  }) as readonly PuntoInteres[];
}

/**
 * Mapea un documento de Firestore a un `PropertyDto` (tipo plano, sin Domain).
 * Los timestamps de Firestore se convierten a string ISO.
 * Preserva autoTranslate y enPendiente en todos los campos traducibles.
 */
function documentoAPropertyDto(snap: { id: string; data(): unknown }): PropertyDto {
  const data = snap.data() as Record<string, unknown>;
  const proyecto = data.proyecto as
    | {
        etapa?: unknown;
        fechaEntregaEstimada?: unknown;
        unidadesDisponibles?: unknown;
      }
    | undefined;

  return {
    id: snap.id,
    codigo: String(data.codigo ?? ''),
    slug: String(data.slug ?? ''),
    status: (data.status ?? 'HIDDEN') as EstadoPropiedad,
    operacion: data.operacion as import('@jf/shared-types').Operacion,
    tipo: data.tipo as import('@jf/shared-types').TipoInmueble,
    titulo: mapTranslatable(data.titulo),
    descripcion: data.descripcion ? mapTranslatable(data.descripcion) : undefined,
    precio: Number(data.precio ?? 0),
    departamento: String(data.departamento ?? ''),
    municipio: String(data.municipio ?? ''),
    ...enlaceMapaGuardado(data),
    createdAt: data.createdAt ? toISO(data.createdAt) : new Date().toISOString(),
    updatedAt: data.updatedAt ? toISO(data.updatedAt) : new Date().toISOString(),
    fechaPublicacion: data.fechaPublicacion ? toISO(data.fechaPublicacion) : undefined,
    destacada: !!data.destacada,
    estrato: data.estrato as number | undefined,
    predial: aPesos(data.predial),
    administracion: aPesos(data.administracion),
    acabados: data.acabados ? mapTranslatable(data.acabados) : undefined,
    antiguedad: data.antiguedad as string | undefined,
    ...condicionGuardada(data),
    areaConstruida: data.areaConstruida as number | undefined,
    areaLote: data.areaLote as number | undefined,
    dormitorios: data.dormitorios as number | undefined,
    banos: data.banos as number | undefined,
    parqueaderos: data.parqueaderos as number | undefined,
    deposito: data.deposito as number | undefined,
    amenidades: data.amenidades as readonly string[] | undefined,
    puntosInteres: mapPuntosInteres(data.puntosInteres),
    fotos: data.fotos as readonly import('@jf/shared-types').Foto[] | undefined,
    videos: data.videos as readonly import('@jf/shared-types').VideoYouTube[] | undefined,
    panoramas: data.panoramas as readonly import('@jf/shared-types').Panorama[] | undefined,
    proyecto: proyecto
      ? {
          etapa: proyecto.etapa ? mapTranslatable(proyecto.etapa) : undefined,
          fechaEntregaEstimada: proyecto.fechaEntregaEstimada as string | undefined,
          unidadesDisponibles: proyecto.unidadesDisponibles as number | undefined,
        }
      : undefined,
  };
}

/** Convierte un valor de timestamp de Firestore a string ISO. */
/**
 * Visibilidad en lectura pública por id o slug (AC1.7.7): `ACTIVE` siempre; `HIDDEN` solo con
 * identidad de administrador; `DELETED` nunca, ni con sesión (está en la papelera).
 */
function visibleEnPublico(status: PropertyDto['status'], includeHidden?: boolean): boolean {
  if (status === 'ACTIVE') return true;
  return status === 'HIDDEN' && includeHidden === true;
}

function toISO(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date(value as number).toISOString();
}

/**
 * Pesos enteros guardados. Documentos anteriores los tienen como texto («250000» o «250.000»):
 * se convierten si son una cifra; cualquier otro texto se descarta.
 */
function aPesos(valor: unknown): number | undefined {
  if (typeof valor === 'number' && Number.isInteger(valor) && valor >= 0) return valor;
  if (typeof valor !== 'string') return undefined;
  const limpio = valor.trim();
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(limpio)) return undefined;
  return Number(limpio.replace(/\./g, ''));
}

/**
 * Área de lote, parqueaderos y amenidades de la tarjeta: el catálogo los filtra en el navegador
 * (AC2.2.1). Solo se incluyen si el documento los tiene con el tipo correcto.
 */
/** Solo un valor del catálogo cerrado; cualquier otro dato guardado se ignora. */
const esCondicion = (valor: unknown): valor is Condicion =>
  CONDICIONES.some((condicion) => condicion === valor);

function condicionGuardada(data: Record<string, unknown>): { condicion?: Condicion } {
  const { condicion } = data;
  return esCondicion(condicion) ? { condicion } : {};
}

/** La ficha pública abre el enlace tal cual: uno guardado que no sea de Google Maps se ignora. */
function enlaceMapaGuardado(data: Record<string, unknown>): { enlaceMapa?: string } {
  const { enlaceMapa } = data;
  return typeof enlaceMapa === 'string' && esEnlaceGoogleMaps(enlaceMapa) ? { enlaceMapa } : {};
}

function camposFiltrables(
  data: Record<string, unknown>,
): Pick<PropertyCardDto, 'areaLote' | 'parqueaderos' | 'amenidades' | 'condicion'> {
  const { areaLote, parqueaderos, amenidades } = data;
  return {
    ...condicionGuardada(data),
    ...(typeof areaLote === 'number' ? { areaLote } : {}),
    ...(typeof parqueaderos === 'number' ? { parqueaderos } : {}),
    ...(Array.isArray(amenidades)
      ? { amenidades: amenidades.filter((a): a is string => typeof a === 'string') }
      : {}),
  };
}

/** Extrae los campos de portada (posición 1) para la tarjeta. */
function extraerPortada(fotos?: unknown[]): PropertyCardDto['portada'] {
  if (!fotos || fotos.length === 0) return undefined;
  const primera = fotos[0] as { derivados?: unknown };
  if (!primera?.derivados) return undefined;
  return primera.derivados as unknown as PropertyCardDto['portada'];
}

/**
 * Adaptador Firestore de `PropertiesRepository`.
 *
 * Genera el código secuencial `JF-XXXX` mediante un contador atómico en
 * `counters/property` (D6, AC1.7.1).
 *
 * No importa Domain: devuelve DTOs planos. Application se encarga de
 * convertirlos a entidades si necesita reglas de dominio.
 */
export function createFirestorePropertiesRepository(
  db: Firestore,
  now: () => number = Date.now,
): PropertiesRepository & PropertyTransitionRepository {
  const propiedades = db.collection('properties');
  const { resolverDocRef, transact, ...transitions } = createFirestorePropertyTransitions(
    db,
    documentoAPropertyDto,
    now,
  );

  async function generarCodigoSecuencial(): Promise<string> {
    const contadorRef = db.doc(`${CODIGOS_SECUENCIALES}/${DOC_CODIGO_PROPIEDAD}`);

    const siguiente = await db.runTransaction(async (tx) => {
      const snap = await tx.get(contadorRef);
      const actual = snap.exists ? ((snap.data() as { secuencial: number }).secuencial ?? 0) : 0;
      const nuevo = actual + 1;
      tx.set(contadorRef, { secuencial: nuevo }, { merge: true });
      return nuevo;
    });

    return `JF-${String(siguiente).padStart(4, '0')}`;
  }

  /** Convierte TranslatableInputDto a objeto plano para Firestore. */
  function toFirestoreTranslatable(input: TranslatableInputDto): Record<string, unknown> {
    const result: Record<string, unknown> = { es: input.es };
    if (input.en !== undefined) result.en = input.en;
    if (input.autoTranslate !== undefined) result.autoTranslate = input.autoTranslate;
    // AC0.5.11: el estado «Pendiente» que decidió la traducción se guarda tal cual.
    if (input.enPendiente !== undefined) result.enPendiente = input.enPendiente;
    return result;
  }

  async function crear(input: CrearPropertyInputDto): Promise<CrearPropertyResult> {
    const id = crypto.randomUUID();
    const codigo = await generarCodigoSecuencial();
    const ahora = new Date().toISOString();
    const slug = `${slugify(input.titulo.es)}-${codigo}`;

    validarMedios({
      fotos: input.fotos,
      videos: input.videos,
      panoramas: input.panoramas,
    });

    await db.doc(`properties/${id}`).set({
      codigo,
      slug,
      status: 'HIDDEN',
      operacion: input.operacion,
      tipo: input.tipo,
      titulo: toFirestoreTranslatable(input.titulo),
      ...(input.descripcion !== undefined && {
        descripcion: toFirestoreTranslatable(input.descripcion),
      }),
      precio: input.precio,
      departamento: input.departamento,
      municipio: input.municipio,
      ...(input.enlaceMapa !== undefined && { enlaceMapa: input.enlaceMapa }),
      createdAt: ahora,
      updatedAt: ahora,
      ...(input.estrato !== undefined && { estrato: input.estrato }),
      ...(input.predial !== undefined && { predial: input.predial }),
      ...(input.administracion !== undefined && {
        administracion: input.administracion,
      }),
      ...(input.acabados !== undefined && { acabados: toFirestoreTranslatable(input.acabados) }),
      ...(input.antiguedad !== undefined && { antiguedad: input.antiguedad }),
      ...(input.condicion !== undefined && { condicion: input.condicion }),
      ...(input.areaConstruida !== undefined && {
        areaConstruida: input.areaConstruida,
      }),
      ...(input.areaLote !== undefined && { areaLote: input.areaLote }),
      ...(input.dormitorios !== undefined && { dormitorios: input.dormitorios }),
      ...(input.banos !== undefined && { banos: input.banos }),
      ...(input.parqueaderos !== undefined && {
        parqueaderos: input.parqueaderos,
      }),
      ...(input.deposito !== undefined && { deposito: input.deposito }),
      ...(input.amenidades !== undefined && { amenidades: input.amenidades }),
      ...(input.puntosInteres !== undefined && {
        puntosInteres: input.puntosInteres
          ? input.puntosInteres.map((pi) => ({
              categoria: pi.categoria,
              etiqueta: {
                es: pi.etiqueta!.es,
                en: pi.etiqueta!.en,
                autoTranslate: pi.etiqueta!.autoTranslate,
                enPendiente:
                  pi.etiqueta!.enPendiente ??
                  (pi.etiqueta!.autoTranslate === true && !pi.etiqueta!.en),
              },
            }))
          : undefined,
      }),
      ...(input.fotos !== undefined && { fotos: input.fotos }),
      ...(input.videos !== undefined && { videos: input.videos }),
      ...(input.panoramas !== undefined && { panoramas: input.panoramas }),
      ...(input.destacada !== undefined && { destacada: input.destacada }),
      ...(input.proyecto !== undefined && {
        proyecto: {
          ...(input.proyecto.etapa !== undefined
            ? { etapa: toFirestoreTranslatable(input.proyecto.etapa) }
            : {}),
          ...(input.proyecto.fechaEntregaEstimada !== undefined
            ? { fechaEntregaEstimada: input.proyecto.fechaEntregaEstimada }
            : {}),
          ...(input.proyecto.unidadesDisponibles !== undefined
            ? { unidadesDisponibles: input.proyecto.unidadesDisponibles }
            : {}),
        },
      }),
    });

    const property: PropertyDto = {
      id,
      codigo,
      slug,
      status: 'HIDDEN' as EstadoPropiedad,
      operacion: input.operacion,
      tipo: input.tipo,
      titulo: {
        es: input.titulo.es,
        en: input.titulo.en,
        autoTranslate: input.titulo.autoTranslate,
        enPendiente:
          input.titulo.enPendiente ?? (input.titulo.autoTranslate === true && !input.titulo.en),
      },
      descripcion: input.descripcion
        ? {
            es: input.descripcion.es,
            en: input.descripcion.en,
            autoTranslate: input.descripcion.autoTranslate,
            enPendiente:
              input.descripcion.enPendiente ??
              (input.descripcion.autoTranslate === true && !input.descripcion.en),
          }
        : undefined,
      precio: input.precio,
      departamento: input.departamento,
      municipio: input.municipio,
      ...(input.enlaceMapa !== undefined && { enlaceMapa: input.enlaceMapa }),
      createdAt: ahora,
      updatedAt: ahora,
      destacada: input.destacada ?? false,
      estrato: input.estrato,
      predial: input.predial,
      administracion: input.administracion,
      acabados: input.acabados
        ? {
            es: input.acabados.es,
            en: input.acabados.en,
            autoTranslate: input.acabados.autoTranslate,
            enPendiente:
              input.acabados.enPendiente ??
              (input.acabados.autoTranslate === true && !input.acabados.en),
          }
        : undefined,
      antiguedad: input.antiguedad,
      ...(input.condicion !== undefined && { condicion: input.condicion }),
      areaConstruida: input.areaConstruida,
      areaLote: input.areaLote,
      dormitorios: input.dormitorios,
      banos: input.banos,
      parqueaderos: input.parqueaderos,
      deposito: input.deposito,
      amenidades: input.amenidades,
      puntosInteres: input.puntosInteres
        ? input.puntosInteres.map((pi) => ({
            categoria: pi.categoria,
            etiqueta: {
              es: pi.etiqueta!.es,
              en: pi.etiqueta!.en,
              autoTranslate: pi.etiqueta!.autoTranslate,
              enPendiente:
                pi.etiqueta!.enPendiente ??
                (pi.etiqueta!.autoTranslate === true && !pi.etiqueta!.en),
            },
          }))
        : undefined,
      fotos: input.fotos,
      videos: input.videos,
      panoramas: input.panoramas,
      proyecto: input.proyecto
        ? {
            etapa: input.proyecto.etapa
              ? {
                  es: input.proyecto.etapa.es,
                  en: input.proyecto.etapa.en,
                  autoTranslate: input.proyecto.etapa.autoTranslate,
                  enPendiente:
                    input.proyecto.etapa.autoTranslate === true && !input.proyecto.etapa.en,
                }
              : undefined,
            fechaEntregaEstimada: input.proyecto.fechaEntregaEstimada,
            unidadesDisponibles: input.proyecto.unidadesDisponibles,
          }
        : undefined,
    };

    return { property };
  }

  async function findByIdOrSlug(
    idOrSlug: string,
    esPublico: boolean,
    includeHidden?: boolean,
  ): Promise<ObtenerPropertyResult | null> {
    // 1) Intentar por ID de documento
    const porIdSnap = await db.doc(`properties/${idOrSlug}`).get();
    if (porIdSnap.exists) {
      const property = documentoAPropertyDto(porIdSnap);
      if (esPublico && !visibleEnPublico(property.status, includeHidden)) return null;
      return { property, esPublico };
    }

    // 2) Intentar por slug
    const porSlugSnap = await propiedades.where('slug', '==', idOrSlug).limit(1).get();
    if (porSlugSnap.empty) {
      return null;
    }
    const property = documentoAPropertyDto(porSlugSnap.docs[0]);
    if (esPublico && !visibleEnPublico(property.status, includeHidden)) return null;
    return { property, esPublico };
  }

  async function listPublico(filtros: FiltrosListadoPublico): Promise<ListadoPublicoResult> {
    // Todos los filtros where deben ir antes de cualquier orderBy. Cuando hay
    // rango de precio, Firestore exige que el primer orderBy sea sobre precio.
    let consulta = propiedades
      .where('operacion', '==', filtros.operacion)
      .where('destacada', '==', filtros.destacada);

    consulta = consulta.where('status', '==', 'ACTIVE');

    if (filtros.tipo) {
      consulta = consulta.where('tipo', '==', filtros.tipo);
    }

    if (filtros.departamento && filtros.municipio) {
      consulta = consulta.where('departamento', '==', filtros.departamento);
      consulta = consulta.where('municipio', '==', filtros.municipio);
    }

    if (filtros.precioMin !== undefined) {
      consulta = consulta.where('precio', '>=', filtros.precioMin);
    }

    if (filtros.precioMax !== undefined) {
      consulta = consulta.where('precio', '<=', filtros.precioMax);
    }

    if (filtros.precioMin !== undefined || filtros.precioMax !== undefined) {
      consulta = consulta.orderBy('precio', 'asc');
    }

    consulta = consulta.orderBy('createdAt', 'desc').orderBy('__name__', 'desc');

    consulta = consulta.limit(filtros.limit ?? 12);

    if (filtros.cursor) {
      const cursorData: { createdAt: unknown; id: string } = JSON.parse(
        Buffer.from(filtros.cursor, 'base64').toString('utf-8'),
      );
      // El payload del cursor es opaco { createdAt, id }. Con precio como primer
      // orderBy, startAfter(createdAt, id) ya no es válido. Se resuelve el
      // documento por id y se pasa el snapshot a startAfter para que Firestore
      // derive todos los valores del cursor. Si el documento ya no existe, se
      // devuelve una pagina vacia sin lanzar.
      const cursorSnap = await db.doc(`properties/${cursorData.id}`).get();
      if (!cursorSnap.exists) {
        return { items: [], nextCursor: undefined };
      }
      consulta = consulta.startAfter(cursorSnap);
    }

    const snap = await consulta.get();

    const items: PropertyCardDto[] = snap.docs.map((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      return {
        id: docSnap.id,
        codigo: String(data.codigo ?? ''),
        slug: String(data.slug ?? ''),
        operacion: data.operacion as import('@jf/shared-types').Operacion,
        tipo: data.tipo as import('@jf/shared-types').TipoInmueble,
        titulo: {
          es: String((data.titulo as { es?: string })?.es ?? ''),
          en: (data.titulo as { en?: string })?.en,
        },
        precio: Number(data.precio ?? 0),
        departamento: String(data.departamento ?? ''),
        municipio: String(data.municipio ?? ''),
        dormitorios: data.dormitorios as number | undefined,
        banos: data.banos as number | undefined,
        areaConstruida: data.areaConstruida as number | undefined,
        estrato: data.estrato as number | undefined,
        ...camposFiltrables(data),
        portada: extraerPortada(data.fotos as unknown[]),
        destacada: !!data.destacada,
        createdAt: data.createdAt ? toISO(data.createdAt) : '',
      };
    });

    let nextCursor: string | undefined;
    if (snap.docs.length === (filtros.limit ?? 12)) {
      const ultimo = snap.docs[snap.docs.length - 1];
      const ultimoData = ultimo.data() as Record<string, unknown>;
      const cursorObj = {
        createdAt: ultimoData.createdAt ? toISO(ultimoData.createdAt) : '',
        id: ultimo.id,
      };
      nextCursor = Buffer.from(JSON.stringify(cursorObj)).toString('base64');
    }

    return { items, nextCursor };
  }

  async function listAdmin(filtros: FiltrosListadoAdmin): Promise<ListadoAdminResult> {
    // Los tres filtros van siempre como `in` para reutilizar el índice compuesto
    // status+operacion+destacada+createdAt sin exigir índices nuevos.
    const limite = filtros.limit ?? 12;

    let consulta = propiedades
      .where('status', 'in', filtros.status)
      .where('operacion', 'in', filtros.operacion)
      .where('destacada', 'in', filtros.destacada)
      .orderBy('createdAt', 'desc')
      .orderBy('__name__', 'desc')
      .limit(limite + 1);

    if (filtros.cursor) {
      const cursorData: { createdAt: unknown; id: string } = JSON.parse(
        Buffer.from(filtros.cursor, 'base64').toString('utf-8'),
      );
      const cursorSnap = await db.doc(`properties/${cursorData.id}`).get();
      if (!cursorSnap.exists) {
        return { items: [], nextCursor: undefined };
      }
      consulta = consulta.startAfter(cursorSnap);
    }

    const snap = await consulta.get();
    const docs = snap.docs.slice(0, limite);

    const items: AdminPropertyListItemDto[] = docs.map((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      return {
        id: docSnap.id,
        codigo: String(data.codigo ?? ''),
        slug: String(data.slug ?? ''),
        titulo: {
          es: String((data.titulo as { es?: string })?.es ?? ''),
          en: (data.titulo as { en?: string })?.en,
        },
        operacion: data.operacion as import('@jf/shared-types').Operacion,
        status: data.status as EstadoPropiedad,
        ...(data.status === 'DELETED' &&
          data.expiresAt instanceof Timestamp && {
            expiresAt: data.expiresAt.toDate().toISOString(),
          }),
        destacada: !!data.destacada,
        createdAt: data.createdAt ? toISO(data.createdAt) : '',
        updatedAt: data.updatedAt ? toISO(data.updatedAt) : '',
      };
    });

    let nextCursor: string | undefined;
    if (snap.docs.length > limite) {
      const ultimo = docs[docs.length - 1];
      const ultimoData = ultimo.data() as Record<string, unknown>;
      const cursorObj = {
        createdAt: ultimoData.createdAt ? toISO(ultimoData.createdAt) : '',
        id: ultimo.id,
      };
      nextCursor = Buffer.from(JSON.stringify(cursorObj)).toString('base64');
    }

    return { items, nextCursor };
  }

  async function getFeatured(): Promise<readonly PropertyCardDto[]> {
    const snap = await propiedades
      .where('status', '==', 'ACTIVE')
      .where('destacada', '==', true)
      .orderBy('fechaPublicacion', 'desc')
      .orderBy('__name__', 'asc')
      .limit(12)
      .get();

    return snap.docs.map((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      return {
        id: docSnap.id,
        codigo: String(data.codigo ?? ''),
        slug: String(data.slug ?? ''),
        operacion: data.operacion as import('@jf/shared-types').Operacion,
        tipo: data.tipo as import('@jf/shared-types').TipoInmueble,
        titulo: {
          es: String((data.titulo as { es?: string })?.es ?? ''),
          en: (data.titulo as { en?: string })?.en,
        },
        precio: Number(data.precio ?? 0),
        departamento: String(data.departamento ?? ''),
        municipio: String(data.municipio ?? ''),
        dormitorios: data.dormitorios as number | undefined,
        banos: data.banos as number | undefined,
        areaConstruida: data.areaConstruida as number | undefined,
        estrato: data.estrato as number | undefined,
        ...camposFiltrables(data),
        portada: extraerPortada(data.fotos as unknown[]),
        destacada: true,
        createdAt: data.createdAt ? toISO(data.createdAt) : '',
      };
    });
  }

  async function update(
    idOrSlug: string,
    input: ActualizarPropertyInputDto,
    { expectedUpdatedAt, validateCandidate }: PropertyUpdateOptions = {},
  ): Promise<{ property: PropertyDto }> {
    const docRef = await resolverDocRef(idOrSlug);

    return transact(docRef, ({ tx, ref, data, ahora }) => {
      if (expectedUpdatedAt !== undefined) {
        const storedISO = data.updatedAt ? toISO(data.updatedAt) : undefined;
        if (storedISO !== expectedUpdatedAt) {
          throw new ApiError(
            errorCode.conflict,
            'El inmueble ha sido modificado por otro usuario. Recarga e inténtalo de nuevo.',
          );
        }
      }
      if (input.fotos !== undefined || input.panoramas !== undefined) {
        exigirPropiedadEditable(data, ahora);
      }

      const actualizaciones: Record<string, unknown> = { updatedAt: new Date(ahora).toISOString() };

      if (input.operacion !== undefined) actualizaciones.operacion = input.operacion;
      if (input.tipo !== undefined) actualizaciones.tipo = input.tipo;
      if (input.titulo !== undefined)
        actualizaciones.titulo = toFirestoreTranslatable(input.titulo);
      if (input.descripcion !== undefined)
        actualizaciones.descripcion = toFirestoreTranslatable(input.descripcion);
      if (input.precio !== undefined) actualizaciones.precio = input.precio;
      if (input.departamento !== undefined) actualizaciones.departamento = input.departamento;
      if (input.municipio !== undefined) actualizaciones.municipio = input.municipio;
      // `null` borra el dato opcional guardado (AC4.1.13); `undefined` lo deja como está.
      const borrados = CAMPOS_BORRABLES.filter((campo) => input[campo] === null);
      for (const campo of CAMPOS_BORRABLES) {
        const valor = input[campo];
        if (valor !== undefined && valor !== null) actualizaciones[campo] = valor;
      }
      if (input.acabados !== undefined)
        actualizaciones.acabados = toFirestoreTranslatable(input.acabados);
      if (input.amenidades !== undefined) actualizaciones.amenidades = input.amenidades;
      if (input.puntosInteres !== undefined) actualizaciones.puntosInteres = input.puntosInteres;
      if (input.fotos !== undefined) actualizaciones.fotos = input.fotos;
      if (input.videos !== undefined) actualizaciones.videos = input.videos;
      if (input.panoramas !== undefined) actualizaciones.panoramas = input.panoramas;
      if (input.destacada !== undefined) actualizaciones.destacada = input.destacada;
      if (input.proyecto !== undefined) {
        actualizaciones.proyecto = {
          ...(input.proyecto.etapa !== undefined
            ? { etapa: toFirestoreTranslatable(input.proyecto.etapa) }
            : {}),
          ...(input.proyecto.fechaEntregaEstimada !== undefined
            ? { fechaEntregaEstimada: input.proyecto.fechaEntregaEstimada }
            : {}),
          ...(input.proyecto.unidadesDisponibles !== undefined
            ? { unidadesDisponibles: input.proyecto.unidadesDisponibles }
            : {}),
        };
      }

      const property = documentoAPropertyDto({
        id: ref.id,
        data: () => {
          const fusion: Record<string, unknown> = { ...data, ...actualizaciones };
          for (const campo of borrados) delete fusion[campo];
          return fusion;
        },
      });
      validateCandidate?.(property);
      validarMedios({ fotos: input.fotos, videos: input.videos, panoramas: input.panoramas });
      tx.update(ref, {
        ...actualizaciones,
        ...Object.fromEntries(borrados.map((campo) => [campo, FieldValue.delete()])),
      });
      return { property };
    });
  }

  return {
    create: crear,
    findByIdOrSlug,
    listPublico,
    listAdmin,
    getFeatured,
    update,
    ...transitions,
  };
}
