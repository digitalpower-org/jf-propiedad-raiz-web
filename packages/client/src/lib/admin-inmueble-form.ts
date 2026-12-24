/**
 * Lógica pura del editor de inmuebles del panel (AC4.1.2–AC4.1.6): estado del formulario,
 * validación en español, conversión al cuerpo de POST/PUT /api/v1/properties y lista de lo
 * que falta para publicar. Sin React, para probarla aparte.
 */
import type {
  Amenidad,
  Condicion,
  Foto,
  Operacion,
  Panorama,
  PropertyDetail,
  PuntoInteres,
  PuntoInteresCategoria,
  TipoInmueble,
} from '@jf/shared-types';
import { condicionesDe } from './catalog-filters';
import { DEPARTAMENTOS, municipiosDe } from './consignment/locations';
import { esEnlaceGoogleMaps } from './enlace-mapa';
import { categoriaPuntoInteres } from './puntos-interes';
import { estadoTraduccion, type EstadoTraduccion } from './traduccion';

export interface TextoBilingue {
  es: string;
  en: string;
  /**
   * Traducción automática de este campo (AC4.1.4). `false` la apaga: el inglés se escribe a mano.
   * Sin valor está activa, como en el backend (AC0.5.10).
   */
  auto?: boolean;
}

/** Valor del selector para un ítem sin categoría (AC2.4.4: «se permiten ítems personalizados»). */
export const PERSONALIZADO = 'PERSONALIZADO';

export interface FilaPuntoInteres {
  /** Solo para la clave de React; no se envía. */
  id: string;
  /** Vacía en una fila nueva: se elige a propósito, no se hereda una por defecto. */
  categoria: PuntoInteresCategoria | typeof PERSONALIZADO | '';
  /** Detalle opcional en una categoría; obligatorio en un ítem personalizado. */
  etiqueta: TextoBilingue;
  /** Etiqueta tal como llegó del backend: si el español cambia, su inglés deja de valer. */
  original: TextoBilingue;
  /** Estado de la traducción guardada (AC0.5.11); sin valor si la fila es nueva. */
  estado?: EstadoTraduccion;
}

export interface FormInmueble {
  operacion: Operacion | '';
  tipo: TipoInmueble | '';
  destacada: boolean;
  titulo: TextoBilingue;
  descripcion: TextoBilingue;
  acabados: TextoBilingue;
  departamento: string;
  municipio: string;
  /** Enlace de Google Maps (AC1.7.13); vacío = la ficha no muestra el pin. */
  enlaceMapa: string;
  /** Pesos colombianos; se aceptan puntos de miles. */
  precio: string;
  administracion: string;
  predial: string;
  estrato: string;
  /** Condición de la obra (AC1.7.12); vacía = sin especificar. No aplica a proyectos. */
  condicion: Condicion | '';
  antiguedad: string;
  areaConstruida: string;
  areaLote: string;
  dormitorios: string;
  banos: string;
  parqueaderos: string;
  deposito: string;
  amenidades: Amenidad[];
  puntosInteres: FilaPuntoInteres[];
  /** Orden = posición; la primera es la portada (US4.2). */
  fotos: Foto[];
  /** Enlaces de YouTube, como máximo `MAX_VIDEOS` (AC4.3.1); una fila vacía es un error. */
  videos: string[];
  /** Panorámicas 360°, como máximo `MAX_PANORAMAS` (AC4.3.3). */
  panoramas: Panorama[];
  proyecto: { etapa: TextoBilingue; fechaEntregaEstimada: string; unidadesDisponibles: string };
}

export type ErroresInmueble = Partial<Record<string, string>>;

const vacio = (): TextoBilingue => ({ es: '', en: '' });

export function formularioVacio(): FormInmueble {
  return {
    operacion: '',
    tipo: '',
    destacada: false,
    titulo: vacio(),
    descripcion: vacio(),
    acabados: vacio(),
    departamento: '',
    municipio: '',
    enlaceMapa: '',
    precio: '',
    administracion: '',
    predial: '',
    estrato: '',
    condicion: '',
    antiguedad: '',
    areaConstruida: '',
    areaLote: '',
    dormitorios: '',
    banos: '',
    parqueaderos: '',
    deposito: '',
    amenidades: [],
    puntosInteres: [],
    fotos: [],
    videos: [],
    panoramas: [],
    proyecto: { etapa: vacio(), fechaEntregaEstimada: '', unidadesDisponibles: '' },
  };
}

const texto = (v?: number | string) => (v === undefined || v === null ? '' : String(v));
const bilingue = (t?: { es?: string; en?: string; autoTranslate?: boolean }): TextoBilingue => ({
  es: t?.es ?? '',
  en: t?.en ?? '',
  ...(t?.autoTranslate === false ? { auto: false } : {}),
});

export function nuevaFilaPuntoInteres(): FilaPuntoInteres {
  return {
    id: `punto-${crypto.randomUUID()}`,
    categoria: '',
    etiqueta: vacio(),
    original: vacio(),
  };
}

/**
 * Puntos del backend → filas del editor. Una categoría cuya etiqueta es solo su propio nombre
 * (así la guarda el editor cuando no hay detalle) se muestra con el detalle vacío.
 */
export function filasPuntosInteres(puntos?: readonly PuntoInteres[]): FilaPuntoInteres[] {
  return (puntos ?? []).map((p, i) => {
    const original = bilingue(p.etiqueta);
    const categoria = categoriaPuntoInteres(p.categoria);
    const soloNombre = categoria !== undefined && original.es === categoria.es;
    return {
      id: `punto-${i}`,
      categoria: categoria?.value ?? PERSONALIZADO,
      etiqueta: soloNombre ? vacio() : { ...original },
      original,
      // Una categoría sin detalle no se traduce: no lleva estado.
      ...(soloNombre ? {} : { estado: estadoTraduccion(p.etiqueta) }),
    };
  });
}

/** Videos y panorámicas llegan como tuplas con huecos opcionales: se quedan solo los presentes. */
const definidos = <T>(lista: readonly (T | undefined)[] | undefined): T[] =>
  (lista ?? []).filter((x): x is T => x !== undefined);

export const MAX_VIDEOS = 2;
export const MAX_PANORAMAS = 3;

/** Video corto de YouTube (`youtube.com/shorts/ID`), el formato que da el celular al grabar en vertical. */
const SHORTS = /^https?:\/\/(www\.|m\.)?youtube\.com\/shorts\/([\w-]{11})([?&]\S*)?$/;

/**
 * Enlace de video de YouTube en uno de los formatos admitidos (AC4.3.1): `youtube.com/watch?v=`,
 * `youtu.be/`, `youtube.com/embed/` o `youtube.com/shorts/`. El backend además comprueba que el
 * video exista (oEmbed).
 */
export function esEnlaceYouTube(url: string): boolean {
  const id = '[\\w-]{11}';
  return [
    new RegExp(`^https?://(www\\.|m\\.)?youtube\\.com/watch\\?(\\S*&)?v=${id}(&\\S*)?$`),
    new RegExp(`^https?://youtu\\.be/${id}([?&]\\S*)?$`),
    new RegExp(`^https?://(www\\.)?youtube(-nocookie)?\\.com/embed/${id}([?&]\\S*)?$`),
    SHORTS,
  ].some((formato) => formato.test(url.trim()));
}

/**
 * Enlace que se guarda: los Shorts pasan a `youtube.com/watch?v=ID` (el mismo video), así la
 * comprobación del backend y el reproductor de la ficha reciben el formato clásico.
 */
export function normalizarEnlaceYouTube(url: string): string {
  const limpio = url.trim();
  const corto = SHORTS.exec(limpio);
  return corto ? `https://www.youtube.com/watch?v=${corto[2]}` : limpio;
}

/** Detalle del backend → estado del formulario (para editar). */
export function desdeInmueble(p: PropertyDetail): FormInmueble {
  return {
    operacion: p.operacion,
    tipo: p.tipo,
    destacada: p.destacada,
    titulo: bilingue(p.titulo),
    descripcion: bilingue(p.descripcion),
    acabados: bilingue(p.acabados),
    departamento: p.departamento,
    municipio: p.municipio,
    enlaceMapa: texto(p.enlaceMapa),
    precio: texto(p.precio),
    administracion: texto(p.administracion),
    predial: texto(p.predial),
    estrato: texto(p.estrato),
    condicion: p.condicion ?? '',
    antiguedad: texto(p.antiguedad),
    areaConstruida: texto(p.areaConstruida),
    areaLote: texto(p.areaLote),
    dormitorios: texto(p.dormitorios),
    banos: texto(p.banos),
    parqueaderos: texto(p.parqueaderos),
    deposito: texto(p.deposito),
    amenidades: [...(p.amenidades ?? [])],
    puntosInteres: filasPuntosInteres(p.puntosInteres),
    fotos: [...(p.fotos ?? [])],
    videos: definidos(p.videos),
    panoramas: definidos(p.panoramas),
    proyecto: {
      etapa: bilingue(p.proyecto?.etapa),
      fechaEntregaEstimada: p.proyecto?.fechaEntregaEstimada ?? '',
      unidadesDisponibles: texto(p.proyecto?.unidadesDisponibles),
    },
  };
}

/** «450.000.000» o «450 000 000» → 450000000; `null` si no es un entero. */
export function entero(valor: string): number | null {
  const limpio = valor.trim().replace(/\s/g, '');
  // Puntos solo como separadores de miles bien formados: «450.000.000» sí, «12.5» no.
  if (!/^-?(\d+|\d{1,3}(\.\d{3})+)$/.test(limpio)) return null;
  return Number(limpio.replace(/\./g, ''));
}

/** «85,5» o «85.5» → 85.5; `null` si no es un número. */
export function decimal(valor: string): number | null {
  const limpio = valor.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(limpio) ? Number(limpio) : null;
}

const CONTEOS = ['dormitorios', 'banos', 'parqueaderos', 'deposito'] as const;
const AREAS = ['areaConstruida', 'areaLote'] as const;
/** Administración y predial: pesos enteros no negativos, como en el backend (AC4.1.12). */
const DINERO = ['administracion', 'predial'] as const;
const esProyecto = (f: FormInmueble) => f.operacion === 'PROYECTO_SOBRE_PLANOS';

export function validarFormulario(f: FormInmueble): ErroresInmueble {
  const e: ErroresInmueble = {};
  if (!f.operacion) e.operacion = 'Elija la operación.';
  if (!f.tipo) e.tipo = 'Elija el tipo de inmueble.';
  if (!f.titulo.es.trim()) e['titulo.es'] = 'Escriba el título en español.';

  if (!f.departamento) e.departamento = 'Elija el departamento.';
  else if (!(DEPARTAMENTOS as readonly string[]).includes(f.departamento))
    e.departamento = 'Elija un departamento de la lista.';
  if (!f.municipio) e.municipio = 'Elija el municipio.';
  else if (f.departamento && !municipiosDe(f.departamento).includes(f.municipio))
    e.municipio = `Elija un municipio de ${f.departamento}.`;

  if (f.enlaceMapa.trim() && !esEnlaceGoogleMaps(f.enlaceMapa.trim()))
    e.enlaceMapa = 'Use un enlace de Google Maps: en Maps, «Compartir» → «Copiar enlace».';

  if (!f.precio.trim()) e.precio = 'Escriba el precio.';
  else {
    const precio = entero(f.precio);
    if (precio === null || precio <= 0)
      e.precio = 'El precio debe ser un número entero mayor que 0.';
  }

  for (const campo of DINERO) {
    if (!f[campo].trim()) continue;
    const valor = entero(f[campo]);
    if (valor === null || valor < 0) e[campo] = 'Escriba un valor en pesos, sin decimales.';
  }

  // Misma regla que el backend (AC1.7.12): un alquiler no puede ser obra negra ni obra gris.
  if (
    f.condicion &&
    !esProyecto(f) &&
    !condicionesDe(f.operacion).some((c) => c.value === f.condicion)
  )
    e.condicion = 'Un alquiler solo puede ser «A estrenar» o «Usado».';

  if (f.estrato.trim()) {
    const estrato = entero(f.estrato);
    if (estrato === null || estrato < 1 || estrato > 6) e.estrato = 'El estrato va de 1 a 6.';
  }

  for (const campo of CONTEOS) {
    if (!f[campo].trim()) continue;
    const valor = entero(f[campo]);
    if (valor === null || valor < 0) e[campo] = 'Escriba un número entero (0 o más).';
  }

  for (const campo of AREAS) {
    if (!f[campo].trim()) continue;
    const valor = decimal(f[campo]);
    if (valor === null || valor <= 0) e[campo] = 'Escriba un número mayor que 0.';
  }

  f.puntosInteres.forEach((p, i) => {
    if (!p.categoria) e[`puntosInteres.${i}.categoria`] = 'Elija la categoría.';
    const ruta = `puntosInteres.${i}.etiqueta.es`;
    if (p.etiqueta.es.trim()) return;
    if (p.categoria === PERSONALIZADO) e[ruta] = 'Escriba el punto de interés en español.';
    else if (p.etiqueta.en.trim()) e[ruta] = 'Escriba también el detalle en español.';
  });

  f.videos.forEach((url, i) => {
    if (!url.trim()) e[`videos.${i}`] = 'Pegue el enlace de YouTube o quite esta fila.';
    else if (!esEnlaceYouTube(url))
      e[`videos.${i}`] =
        'Use un enlace de YouTube: youtube.com/watch?v=…, youtu.be/…, youtube.com/shorts/… o youtube.com/embed/….';
  });
  if (f.videos.length > MAX_VIDEOS) e.videos = `Como máximo ${MAX_VIDEOS} videos.`;
  if (f.panoramas.length > MAX_PANORAMAS) e.panoramas = `Como máximo ${MAX_PANORAMAS} panorámicas.`;

  if (esProyecto(f)) {
    const fecha = f.proyecto.fechaEntregaEstimada.trim();
    if (fecha && !/^\d{4}-(0[1-9]|1[0-2])$/.test(fecha))
      e['proyecto.fechaEntregaEstimada'] = 'Use el formato AAAA-MM (por ejemplo 2027-05).';
    const unidades = f.proyecto.unidadesDisponibles.trim();
    if (unidades) {
      const valor = entero(unidades);
      if (valor === null || valor < 0)
        e['proyecto.unidadesDisponibles'] = 'Escriba un número entero (0 o más).';
    }
  }
  return e;
}

type Modo = 'crear' | 'editar';

/** Traducible tal como lo guardó el backend (para comparar con lo editado). */
type Guardado =
  { readonly es?: string; readonly en?: string; readonly enPendiente?: boolean } | undefined;

/**
 * Inglés que vale enviar. El backend guarda tal cual un inglés no vacío (AC0.5.4), así que un
 * inglés sin tocar se omite cuando ya no vale:
 * - si el español cambió, ese inglés quedó viejo y el backend lo traduce de nuevo (AC0.5.5);
 * - si el campo está «Pendiente» con la traducción automática activa, se reintenta (AC0.5.6).
 *   Reenviarlo lo marcaría «Actualizada» con el texto viejo.
 */
export function inglesVigente(t: TextoBilingue, guardado: Guardado): string {
  const en = t.en.trim();
  if (!guardado) return en;
  if (en !== (guardado.en ?? '').trim()) return en;
  const cambioEspanol = t.es.trim() !== (guardado.es ?? '').trim();
  const reintentar = guardado.enPendiente === true && t.auto !== false;
  return cambioEspanol || reintentar ? '' : en;
}

/**
 * ¿El backend traducirá este campo al guardar? Sí si hay español y no se envía inglés, y además
 * el español cambió, no había traducción guardada o estaba «Pendiente» (misma regla que el
 * backend, con `autoTranslate` activo por defecto, AC0.5.1 y AC0.5.6).
 */
export function seTraduceAlGuardar(t: TextoBilingue, guardado: Guardado): boolean {
  const es = t.es.trim();
  if (t.auto === false || !es || inglesVigente(t, guardado)) return false;
  return es !== (guardado?.es ?? '').trim() || !guardado?.en || guardado.enPendiente === true;
}

/**
 * Traducible para el backend. Al crear se omite el inglés vacío; al editar se envía vacío para
 * poder borrarlo. Los opcionales (descripción, acabados, etapa) al editar se envían aunque estén
 * vacíos para poder vaciarlos; al crear se omiten.
 */
function traducible(t: TextoBilingue, modo: Modo, opcional: boolean, guardado?: Guardado) {
  const es = t.es.trim();
  const en = inglesVigente(t, guardado);
  if (opcional && modo === 'crear' && !es) return undefined;
  // Solo se envía apagada: si se omite, el backend la toma como activa (AC0.5.10).
  const auto = t.auto === false ? { autoTranslate: false } : {};
  if (modo === 'editar') return { es, en, ...auto };
  return en ? { es, en, ...auto } : { es, ...auto };
}

/**
 * Fila → punto de interés del backend, que exige `etiqueta.es` siempre. Sin detalle, una
 * categoría lleva su propio nombre en los dos idiomas (no gasta traducción). Si el español
 * cambió y el inglés es el de antes, se omite el inglés para que el backend lo traduzca.
 */
export function aPuntoInteres(p: FilaPuntoInteres): Record<string, unknown> {
  const es = p.etiqueta.es.trim();
  const categoria = categoriaPuntoInteres(p.categoria);
  if (categoria && !es) {
    return { categoria: categoria.value, etiqueta: { es: categoria.es, en: categoria.en } };
  }
  const enVigente = es === p.original.es || p.etiqueta.en !== p.original.en;
  const en = enVigente ? p.etiqueta.en.trim() : '';
  const auto = p.etiqueta.auto === false ? { autoTranslate: false } : {};
  const etiqueta = en ? { es, en, ...auto } : { es, ...auto };
  return categoria ? { categoria: categoria.value, etiqueta } : { etiqueta };
}

/** Textos traducibles del formulario con su nombre en español (US0.5). */
function traducibles(f: FormInmueble): { nombre: string; texto: TextoBilingue }[] {
  return [
    { nombre: 'Título', texto: f.titulo },
    { nombre: 'Descripción', texto: f.descripcion },
    { nombre: 'Acabados', texto: f.acabados },
    ...(esProyecto(f) ? [{ nombre: 'Etapa', texto: f.proyecto.etapa }] : []),
    ...f.puntosInteres.map((p, i) => ({
      nombre: `Punto de interés ${i + 1}`,
      texto: p.etiqueta,
    })),
  ];
}

/** ¿Todos los campos traducibles tienen la traducción automática activa? (interruptor global). */
export function todasConTraduccionAutomatica(f: FormInmueble): boolean {
  return traducibles(f).every(({ texto }) => texto.auto !== false);
}

/**
 * El interruptor global aplica el mismo valor a todos los campos traducibles (AC4.1.4), también
 * a los de proyecto y puntos de interés aunque no se vean.
 */
export function conTraduccionAutomatica(f: FormInmueble, activa: boolean): FormInmueble {
  const poner = (t: TextoBilingue): TextoBilingue => ({ ...t, auto: activa });
  return {
    ...f,
    titulo: poner(f.titulo),
    descripcion: poner(f.descripcion),
    acabados: poner(f.acabados),
    proyecto: { ...f.proyecto, etapa: poner(f.proyecto.etapa) },
    puntosInteres: f.puntosInteres.map((p) => ({ ...p, etiqueta: poner(p.etiqueta) })),
  };
}

/**
 * Campos guardados con la traducción «Pendiente» que se reintentan al guardar: los que tienen
 * español y la traducción automática activa (AC0.5.6). Con ella apagada, el inglés se corrige a
 * mano y reintentar no lo arreglaría.
 */
export function traduccionesPorReintentar(
  f: FormInmueble,
  guardado: PropertyDetail | undefined,
): string[] {
  if (!guardado) return [];
  const guardados = [guardado.titulo, guardado.descripcion, guardado.acabados];
  const campos = [
    { nombre: 'Título', texto: f.titulo, guardado: guardados[0] },
    { nombre: 'Descripción', texto: f.descripcion, guardado: guardados[1] },
    { nombre: 'Acabados', texto: f.acabados, guardado: guardados[2] },
    ...(esProyecto(f)
      ? [{ nombre: 'Etapa', texto: f.proyecto.etapa, guardado: guardado.proyecto?.etapa }]
      : []),
  ];
  const nombres = campos
    .filter((c) => c.guardado?.es?.trim() && c.texto.auto !== false)
    .filter((c) => estadoTraduccion(c.guardado) === 'Pendiente')
    .map((c) => c.nombre);
  f.puntosInteres.forEach((p, i) => {
    if (p.estado === 'Pendiente' && p.etiqueta.auto !== false)
      nombres.push(`Punto de interés ${i + 1}`);
  });
  return nombres;
}

/** Estado del formulario → cuerpo de POST (crear) o PUT (editar; el llamador añade `updatedAt`). */
export function aCuerpo(
  f: FormInmueble,
  modo: Modo,
  /** Inmueble tal como está guardado: decide si el inglés editado sigue vigente. */
  guardado?: PropertyDetail,
): Record<string, unknown> {
  const cuerpo: Record<string, unknown> = {
    operacion: f.operacion,
    tipo: f.tipo,
    titulo: traducible(f.titulo, modo, false, guardado?.titulo),
    departamento: f.departamento,
    municipio: f.municipio,
    precio: entero(f.precio),
    destacada: f.destacada,
    amenidades: [...f.amenidades],
  };
  const poner = (clave: string, valor: unknown) => {
    if (valor !== undefined && valor !== null && valor !== '') cuerpo[clave] = valor;
  };
  // Un opcional vacío que sí estaba guardado se envía como `null`: el backend lo borra (AC4.1.13).
  // Si se omitiera, el dato viejo volvería al guardar.
  const ponerOBorrar = (clave: keyof PropertyDetail, valor: string | number | null) => {
    if (valor !== null && valor !== '') cuerpo[clave] = valor;
    else if (modo === 'editar' && (guardado?.[clave] ?? '') !== '') cuerpo[clave] = null;
  };

  // Al editar siempre se envía la lista (vacía permite quitar todas); al crear, solo si hay fotos.
  if (modo === 'editar' || f.fotos.length > 0) cuerpo.fotos = [...f.fotos];
  // Igual que las fotos: al editar, la lista vacía quita todas las panorámicas.
  if (modo === 'editar' || f.panoramas.length > 0) cuerpo.panoramas = [...f.panoramas];
  // Los videos solo se envían si cambiaron: el backend consulta YouTube por cada uno al guardar.
  const videos = f.videos.map(normalizarEnlaceYouTube);
  const videosGuardados = definidos(guardado?.videos);
  const mismosVideos =
    videos.length === videosGuardados.length &&
    videos.every((url, i) => url === videosGuardados[i]);
  if (modo === 'editar' ? !mismosVideos : videos.length > 0) cuerpo.videos = videos;
  // Igual que las fotos: al editar, la lista vacía quita todos los puntos.
  if (modo === 'editar' || f.puntosInteres.length > 0)
    cuerpo.puntosInteres = f.puntosInteres.map(aPuntoInteres);
  poner('descripcion', traducible(f.descripcion, modo, true, guardado?.descripcion));
  poner('acabados', traducible(f.acabados, modo, true, guardado?.acabados));
  ponerOBorrar('enlaceMapa', f.enlaceMapa.trim());
  for (const campo of DINERO) ponerOBorrar(campo, entero(f[campo]));
  ponerOBorrar('estrato', entero(f.estrato));
  // En un proyecto la condición no se usa (AC1.7.12): no se envía.
  if (!esProyecto(f)) ponerOBorrar('condicion', f.condicion);
  ponerOBorrar('antiguedad', f.antiguedad.trim());
  for (const campo of AREAS) ponerOBorrar(campo, decimal(f[campo]));
  for (const campo of CONTEOS) ponerOBorrar(campo, entero(f[campo]));

  if (esProyecto(f)) {
    const proyecto: Record<string, unknown> = {};
    const etapa = traducible(f.proyecto.etapa, modo, true, guardado?.proyecto?.etapa);
    if (etapa) proyecto.etapa = etapa;
    const fecha = f.proyecto.fechaEntregaEstimada.trim();
    if (fecha) proyecto.fechaEntregaEstimada = fecha;
    const unidades = entero(f.proyecto.unidadesDisponibles);
    if (unidades !== null) proyecto.unidadesDisponibles = unidades;
    cuerpo.proyecto = proyecto;
  }
  return cuerpo;
}

/** Datos que faltan para que el inmueble pueda publicarse (AC1.7.3), con nombres en español. */
export function faltantesParaPublicar(f: FormInmueble, numFotos: number): string[] {
  const faltan: string[] = [];
  if (!f.operacion) faltan.push('Operación');
  if (!f.tipo) faltan.push('Tipo de inmueble');
  if (!f.titulo.es.trim()) faltan.push('Título en español');
  if (!f.departamento) faltan.push('Departamento');
  if (!f.municipio) faltan.push('Municipio');
  const precio = entero(f.precio);
  if (precio === null || precio <= 0) faltan.push('Precio');
  if (numFotos < 1) faltan.push('Al menos una foto');
  return faltan;
}
