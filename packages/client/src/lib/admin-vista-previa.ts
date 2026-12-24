/**
 * Vista previa del editor de inmuebles (AC4.1.9): el estado del formulario, aunque no esté
 * guardado, convertido en la ficha y la tarjeta que pintan los componentes del sitio público.
 * Solo entra lo que está completo y es válido; lo demás se omite como en el sitio.
 */
import type {
  Operacion,
  PropertyCard,
  PropertyDetail,
  PuntoInteres,
  TipoInmueble,
  Translatable,
} from '@jf/shared-types';
import {
  decimal,
  entero,
  esEnlaceYouTube,
  faltantesParaPublicar,
  inglesVigente,
  PERSONALIZADO,
  seTraduceAlGuardar,
  validarFormulario,
  type FilaPuntoInteres,
  type FormInmueble,
  type TextoBilingue,
} from './admin-inmueble-form';
import { categoriaPuntoInteres } from './puntos-interes';

/** Lo mínimo para pintar una vista previa (lo que pide publicar, salvo la foto). */
export function faltantesParaVistaPrevia(f: FormInmueble): string[] {
  return faltantesParaPublicar(f, 1);
}

/**
 * Texto en los dos idiomas para mostrar. El inglés es el editado a mano o el último guardado; si
 * el español cambió y el inglés quedó viejo, o no hay, se omite y el sitio muestra el español.
 */
function textoPrevio(t: TextoBilingue, guardado?: Translatable): Translatable {
  const es = t.es.trim();
  const en = inglesVigente(t, guardado);
  return en ? { es, en } : { es };
}

function puntoPrevio(p: FilaPuntoInteres): PuntoInteres | undefined {
  const es = p.etiqueta.es.trim();
  const etiqueta = textoPrevio(p.etiqueta, p.original.es ? p.original : undefined);
  if (p.categoria === PERSONALIZADO) return es ? { etiqueta } : undefined;
  const categoria = categoriaPuntoInteres(p.categoria);
  if (!categoria) return undefined;
  return es ? { categoria: categoria.value, etiqueta } : { categoria: categoria.value };
}

/** El contrato los tipa como tuplas con huecos: 2 videos y 3 panorámicas como máximo (US4.3). */
function tupla2<T>(lista: readonly T[]): readonly [T?, T?] | undefined {
  const [a, b] = lista;
  if (a === undefined) return undefined;
  return b === undefined ? [a] : [a, b];
}

function tupla3<T>(lista: readonly T[]): readonly [T?, T?, T?] | undefined {
  const [a, b, c] = lista;
  if (a === undefined) return undefined;
  if (b === undefined) return [a];
  return c === undefined ? [a, b] : [a, b, c];
}

/** Número del campo solo si es válido (sin error de validación). */
function numero(
  errores: Partial<Record<string, string>>,
  campo: string,
  valor: string,
  convertir: (v: string) => number | null,
): number | undefined {
  if (errores[campo] || !valor.trim()) return undefined;
  return convertir(valor) ?? undefined;
}

/**
 * Formulario → ficha para la vista previa. `null` si falta lo mínimo (operación, tipo, título,
 * ubicación o precio); el llamador muestra entonces qué falta.
 */
export function fichaPrevia(
  f: FormInmueble,
  guardado: PropertyDetail | undefined,
  ahora: string,
): PropertyDetail | null {
  if (faltantesParaVistaPrevia(f).length > 0) return null;
  const operacion: Operacion | '' = f.operacion;
  const tipo: TipoInmueble | '' = f.tipo;
  const precio = entero(f.precio);
  if (!operacion || !tipo || precio === null) return null;

  const e = validarFormulario(f);
  const descripcion = textoPrevio(f.descripcion, guardado?.descripcion);
  const acabados = f.acabados.es.trim() ? textoPrevio(f.acabados, guardado?.acabados) : undefined;
  const opcional = <K extends string, V>(clave: K, valor: V | undefined) =>
    valor === undefined || valor === '' ? {} : { [clave]: valor };

  const etapa = f.proyecto.etapa.es.trim();
  const fecha = f.proyecto.fechaEntregaEstimada.trim();
  const unidades = numero(
    e,
    'proyecto.unidadesDisponibles',
    f.proyecto.unidadesDisponibles,
    entero,
  );
  const proyecto =
    operacion === 'PROYECTO_SOBRE_PLANOS' && etapa
      ? {
          etapa: textoPrevio(f.proyecto.etapa, guardado?.proyecto?.etapa),
          ...(fecha && !e['proyecto.fechaEntregaEstimada'] ? { fechaEntregaEstimada: fecha } : {}),
          ...(unidades === undefined ? {} : { unidadesDisponibles: unidades }),
        }
      : undefined;

  const puntosInteres = f.puntosInteres
    .map(puntoPrevio)
    .filter((p): p is PuntoInteres => p !== undefined);

  return {
    id: guardado?.id ?? 'vista-previa',
    codigo: guardado?.codigo ?? 'JF-0000',
    slug: guardado?.slug ?? 'vista-previa',
    status: guardado?.status ?? 'HIDDEN',
    operacion,
    tipo,
    titulo: textoPrevio(f.titulo, guardado?.titulo),
    descripcion,
    precio,
    departamento: f.departamento,
    municipio: f.municipio,
    destacada: f.destacada,
    amenidades: [...f.amenidades],
    puntosInteres,
    fotos: [...f.fotos],
    ...opcional('enlaceMapa', e.enlaceMapa ? undefined : f.enlaceMapa.trim()),
    ...opcional('acabados', acabados),
    ...opcional('estrato', numero(e, 'estrato', f.estrato, entero)),
    ...opcional('administracion', numero(e, 'administracion', f.administracion, entero)),
    ...opcional('predial', numero(e, 'predial', f.predial, entero)),
    ...opcional('antiguedad', f.antiguedad.trim()),
    ...opcional('condicion', f.operacion === 'PROYECTO_SOBRE_PLANOS' ? '' : f.condicion),
    ...opcional('areaConstruida', numero(e, 'areaConstruida', f.areaConstruida, decimal)),
    ...opcional('areaLote', numero(e, 'areaLote', f.areaLote, decimal)),
    ...opcional('dormitorios', numero(e, 'dormitorios', f.dormitorios, entero)),
    ...opcional('banos', numero(e, 'banos', f.banos, entero)),
    ...opcional('parqueaderos', numero(e, 'parqueaderos', f.parqueaderos, entero)),
    ...opcional('deposito', numero(e, 'deposito', f.deposito, entero)),
    ...opcional('proyecto', proyecto),
    ...opcional('videos', tupla2(f.videos.map((url) => url.trim()).filter(esEnlaceYouTube))),
    ...opcional('panoramas', tupla3(f.panoramas)),
    ...opcional('fechaPublicacion', guardado?.fechaPublicacion),
    createdAt: guardado?.createdAt ?? ahora,
    updatedAt: guardado?.updatedAt ?? ahora,
  };
}

/** Ficha → tarjeta del listado (AC7.4.1): la portada son los derivados de la primera foto. */
export function tarjetaPrevia(p: PropertyDetail): PropertyCard {
  const portada = p.fotos?.[0]?.derivados;
  return {
    id: p.id,
    codigo: p.codigo,
    slug: p.slug,
    operacion: p.operacion,
    tipo: p.tipo,
    titulo: p.titulo,
    precio: p.precio,
    departamento: p.departamento,
    municipio: p.municipio,
    destacada: p.destacada,
    createdAt: p.createdAt,
    ...(p.estrato === undefined ? {} : { estrato: p.estrato }),
    ...(p.dormitorios === undefined ? {} : { dormitorios: p.dormitorios }),
    ...(p.banos === undefined ? {} : { banos: p.banos }),
    ...(p.areaConstruida === undefined ? {} : { areaConstruida: p.areaConstruida }),
    ...(p.condicion === undefined ? {} : { condicion: p.condicion }),
    ...(portada ? { portada } : {}),
  };
}

/** Campos cuyo inglés se traducirá al guardar (para el aviso de la vista previa en EN). */
export function camposQueSeTraducen(f: FormInmueble, guardado?: PropertyDetail): string[] {
  const campos: string[] = [];
  if (seTraduceAlGuardar(f.titulo, guardado?.titulo)) campos.push('Título');
  if (seTraduceAlGuardar(f.descripcion, guardado?.descripcion)) campos.push('Descripción');
  if (seTraduceAlGuardar(f.acabados, guardado?.acabados)) campos.push('Acabados');
  if (
    f.operacion === 'PROYECTO_SOBRE_PLANOS' &&
    seTraduceAlGuardar(f.proyecto.etapa, guardado?.proyecto?.etapa)
  )
    campos.push('Etapa');
  const puntoSeTraduce = (p: FilaPuntoInteres) =>
    seTraduceAlGuardar(p.etiqueta, p.original.es ? p.original : undefined);
  if (f.puntosInteres.some(puntoSeTraduce)) campos.push('Puntos de interés');
  return campos;
}
