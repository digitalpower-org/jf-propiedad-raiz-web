/**
 * Fotos del editor de inmuebles (US4.2): orden y portada, mensajes de error en español, reducción
 * previa en el navegador (AC4.2.9) y subida por URL presignada + confirmación (US1.8/US1.9).
 * Las panorámicas 360° (US4.3) usan el mismo flujo con `recurso: 'panorama'`, solo JPG y 2:1.
 */
import type { Foto, RecursoMedia } from '@jf/shared-types';
import { httpClient } from './http-client';

export const LADO_MAXIMO = 2048;
/** Las panorámicas conservan hasta 4096 px de ancho: es el tamaño de su derivado (AC7.5.2, AC1.9.13). */
export const LADO_MAXIMO_PANORAMA = 4096;
/** Una subida colgada (señal que se pierde) termina en error con «Reintentar» (AC7.5.4). */
const TIEMPO_MAXIMO_SUBIDA_MS = 120_000;
const TIEMPO_CONFIRMACION_MS = 60_000;
const CALIDAD_JPEG = 0.88;
const INTENTOS_CONFIRMACION = 3;

/** Lado mayor a como máximo `maximo` px, manteniendo la proporción y sin ampliar nunca. */
export function dimensionesReducidas(
  ancho: number,
  alto: number,
  maximo = LADO_MAXIMO,
): { ancho: number; alto: number } {
  const mayor = Math.max(ancho, alto);
  if (mayor <= maximo) return { ancho, alto };
  const escala = maximo / mayor;
  return { ancho: Math.round(ancho * escala), alto: Math.round(alto * escala) };
}

/** Un logo se lleva a este rango: el backend exige 800 px y en la portada mide menos de 200. */
const LADO_MINIMO_LOGO = 800;
const LADO_MAXIMO_LOGO = 1200;

export function dimensionesLogo(ancho: number, alto: number): { ancho: number; alto: number } {
  const mayor = Math.max(ancho, alto);
  if (mayor >= LADO_MINIMO_LOGO) return dimensionesReducidas(ancho, alto, LADO_MAXIMO_LOGO);
  const escala = LADO_MINIMO_LOGO / mayor;
  return {
    ancho: Math.max(1, Math.round(ancho * escala)),
    alto: Math.max(1, Math.round(alto * escala)),
  };
}

export function moverFoto(fotos: readonly Foto[], indice: number, paso: -1 | 1): Foto[] {
  const destino = indice + paso;
  const copia = [...fotos];
  if (destino < 0 || destino >= copia.length) return copia;
  [copia[indice], copia[destino]] = [copia[destino]!, copia[indice]!];
  return copia;
}

/** La lleva a la posición 1 (portada) sin desordenar las demás (AC4.2.3). */
export function hacerPortada(fotos: readonly Foto[], indice: number): Foto[] {
  const copia = [...fotos];
  const [elegida] = copia.splice(indice, 1);
  return elegida ? [elegida, ...copia] : copia;
}

/** Si se quita la portada, la siguiente pasa a serlo (AC4.2.7). */
export function quitarFoto(fotos: readonly Foto[], indice: number): Foto[] {
  return fotos.filter((_, i) => i !== indice);
}

/** Qué se sube: una foto de galería, una panorámica 360° (US4.3) o el logo de una aliada (US4.7). */
export type RecursoSubida = 'foto' | 'panorama' | 'logo';

const NOMBRES: Record<RecursoSubida, { readonly con: string; readonly o: 'o' | 'a' }> = {
  foto: { con: 'la foto', o: 'a' },
  panorama: { con: 'la panorámica', o: 'a' },
  logo: { con: 'el logo', o: 'o' },
};

/**
 * Proporción de una panorámica: 2:1 con ±1 %, la misma tolerancia que valida el backend al
 * guardar (AC4.3.5).
 */
export function esProporcionPanoramica(ancho: number, alto: number): boolean {
  if (ancho <= 0 || alto <= 0) return false;
  const proporcion = ancho / alto;
  return proporcion >= 1.98 && proporcion <= 2.02;
}

/** Error con código, como los del backend, para elegir el mensaje en español. */
export class ErrorMedia extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'ErrorMedia';
  }
}

/** Mensajes en español con los límites; nunca el código crudo (AC4.2.10). */
export function mensajeErrorMedia(
  code: string | undefined,
  recurso: RecursoSubida = 'foto',
): string {
  const { con, o } = NOMBRES[recurso];
  const Con = con.charAt(0).toUpperCase() + con.slice(1);
  switch (code) {
    case 'UNSUPPORTED_MEDIA':
      return recurso === 'panorama'
        ? 'Formato no admitido. Las panorámicas deben ser JPG.'
        : `Formato no admitido. Use ${recurso === 'logo' ? 'un logo' : 'fotos'} JPG, PNG o WebP.`;
    case 'IMAGE_TOO_LARGE':
      return `${Con} es demasiado grande: debe pesar como máximo 10 MB.`;
    case 'IMAGE_TOO_SMALL':
      return `${Con} es muy pequeñ${o}: su lado mayor debe medir al menos 800 px.`;
    case 'PANORAMA_PROPORCION':
      return 'La panorámica debe tener proporción 2:1: el ancho, el doble del alto.';
    default:
      return `No se pudo subir ${con}. Intente de nuevo.`;
  }
}

const ERRORES_DEFINITIVOS = new Set([
  'UNSUPPORTED_MEDIA',
  'IMAGE_TOO_LARGE',
  'IMAGE_TOO_SMALL',
  'PANORAMA_PROPORCION',
]);
const codigoDe = (error: unknown) => (error as { code?: string } | null)?.code;

export class ErrorSubida extends Error {
  constructor(
    message: string,
    readonly etapa: 'subida' | 'confirmacion',
    readonly key?: string,
  ) {
    super(message);
    this.name = 'ErrorSubida';
  }
}

export interface DependenciasSubida {
  readonly reducir: (archivo: File) => Promise<File>;
  readonly firmar: (nombre: string, mimeType: string) => Promise<{ url: string; key: string }>;
  readonly subir: (
    url: string,
    cuerpo: Blob,
    onProgreso: (porcentaje: number) => void,
  ) => Promise<void>;
  readonly confirmar: (key: string) => Promise<Foto>;
}

/** Confirma con la misma clave hasta tres veces (AC1.9.15); los errores de validación no se reintentan. */
export async function confirmarConReintentos(
  key: string,
  confirmar: DependenciasSubida['confirmar'],
): Promise<Foto> {
  let ultimo: unknown;
  for (let intento = 1; intento <= INTENTOS_CONFIRMACION; intento++) {
    try {
      return await confirmar(key);
    } catch (error) {
      ultimo = error;
      if (ERRORES_DEFINITIVOS.has(codigoDe(error) ?? '')) break;
    }
  }
  throw ultimo;
}

async function subirMedia(
  archivo: File,
  onProgreso: (porcentaje: number) => void,
  deps: DependenciasSubida,
  recurso: RecursoSubida,
): Promise<Foto> {
  let key: string;
  try {
    const reducido = await deps.reducir(archivo);
    const firmada = await deps.firmar(reducido.name, reducido.type);
    key = firmada.key;
    await deps.subir(firmada.url, reducido, onProgreso);
  } catch (error) {
    throw new ErrorSubida(mensajeErrorMedia(codigoDe(error), recurso), 'subida');
  }
  return reintentarMedia(key, deps, recurso);
}

async function reintentarMedia(
  key: string,
  deps: Pick<DependenciasSubida, 'confirmar'>,
  recurso: RecursoSubida,
): Promise<Foto> {
  try {
    return await confirmarConReintentos(key, deps.confirmar);
  } catch (error) {
    throw new ErrorSubida(mensajeErrorMedia(codigoDe(error), recurso), 'confirmacion', key);
  }
}

/** Reduce, pide la URL firmada, sube (con progreso) y confirma una foto (AC4.2.1). */
export function subirFoto(
  archivo: File,
  onProgreso: (porcentaje: number) => void,
  deps: DependenciasSubida = dependenciasReales,
): Promise<Foto> {
  return subirMedia(archivo, onProgreso, deps, 'foto');
}

/** Logo de una empresa aliada (US4.7): como una foto, pero conserva el fondo transparente. */
export function subirLogo(
  archivo: File,
  onProgreso: (porcentaje: number) => void,
  deps: DependenciasSubida = dependenciasLogo,
): Promise<Foto> {
  return subirMedia(archivo, onProgreso, deps, 'logo');
}

/** Reintento de una foto cuya subida terminó pero la confirmación falló (AC4.2.6). */
export function reintentarConfirmacion(
  key: string,
  deps: Pick<DependenciasSubida, 'confirmar'> = dependenciasReales,
): Promise<Foto> {
  return reintentarMedia(key, deps, 'foto');
}

/**
 * Panorámica 360° (AC4.3.3): comprueba la proporción 2:1 antes de subir (AC4.3.5) y confirma con
 * `recurso: 'panorama'`.
 */
export function subirPanorama(
  archivo: File,
  onProgreso: (porcentaje: number) => void,
  deps: DependenciasSubida = dependenciasPanorama,
): Promise<Foto> {
  return subirMedia(archivo, onProgreso, deps, 'panorama');
}

export function reintentarPanorama(
  key: string,
  deps: Pick<DependenciasSubida, 'confirmar'> = dependenciasPanorama,
): Promise<Foto> {
  return reintentarMedia(key, deps, 'panorama');
}

// ---- Implementaciones reales (navegador) ----

/** Formatos que se piden; un HEIC solo se acepta si el navegador sabe abrirlo (Safari). */
const FORMATOS_PEDIDOS = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Si el archivo no se puede abrir y no es de un formato pedido, reintentar no sirve: se dice cuáles usar. */
async function abrirImagen(archivo: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch (error) {
    throw FORMATOS_PEDIDOS.has(archivo.type) ? error : new ErrorMedia('UNSUPPORTED_MEDIA');
  }
}

/**
 * Reduce el lado mayor (2048 px las fotos, 4096 las panorámicas) y recomprime a JPEG. `createImageBitmap` con
 * `imageOrientation: 'from-image'` aplica la orientación EXIF, y redibujar en un canvas descarta
 * los metadatos (GPS incluido), AC4.2.9 / AC1.9.11.
 */
async function reducirEnNavegador(
  archivo: File,
  maximo: number,
  comprobar?: (ancho: number, alto: number) => void,
): Promise<File> {
  const imagen = await abrirImagen(archivo);
  try {
    comprobar?.(imagen.width, imagen.height);
  } catch (error) {
    imagen.close();
    throw error;
  }
  const { ancho, alto } = dimensionesReducidas(imagen.width, imagen.height, maximo);
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no permite preparar la foto.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', CALIDAD_JPEG),
  );
  if (!blob) throw new Error('No se pudo preparar la foto.');
  const nombre = archivo.name.replace(/\.[^.]+$/, '') + '.jpg';
  return new File([blob], nombre, { type: 'image/jpeg' });
}

/** Redibuja el logo en PNG, sin fondo, para no perder la transparencia. */
async function prepararLogo(archivo: File): Promise<File> {
  const imagen = await abrirImagen(archivo);
  const { ancho, alto } = dimensionesLogo(imagen.width, imagen.height);
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no permite preparar el logo.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('No se pudo preparar el logo.');
  return new File([blob], archivo.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' });
}

async function firmarEnBff(nombre: string, mimeType: string) {
  const res = await httpClient<{ url: string; key: string }>('/api/media/presigned-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre, mimeType }),
  });
  if (!res.success) throw new Error('Respuesta inesperada al pedir la URL de subida.');
  return res.data;
}

/** PUT directo a R2 con XMLHttpRequest, que (a diferencia de fetch) informa el progreso. */
function subirAR2(url: string, cuerpo: Blob, onProgreso: (porcentaje: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', cuerpo.type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgreso(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`La subida respondió ${xhr.status}.`));
    xhr.onerror = () => reject(new Error('Error de red al subir la foto.'));
    xhr.timeout = TIEMPO_MAXIMO_SUBIDA_MS;
    xhr.ontimeout = () => reject(new Error('La subida tardó demasiado.'));
    xhr.send(cuerpo);
  });
}

const confirmarEnBff =
  (recurso: RecursoMedia) =>
  async (key: string): Promise<Foto> => {
    const res = await httpClient<Foto>('/api/media/confirm', {
      method: 'POST',
      // Genera los derivados (hasta 4096 px en panorámicas): puede pasar de 30 s en frío.
      timeoutMs: TIEMPO_CONFIRMACION_MS,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, recurso }),
    });
    if (!res.success) throw new Error('Respuesta inesperada al confirmar la imagen.');
    return { derivados: res.data.derivados };
  };

const dependenciasReales: DependenciasSubida = {
  reducir: (archivo) => reducirEnNavegador(archivo, LADO_MAXIMO),
  firmar: firmarEnBff,
  subir: subirAR2,
  confirmar: confirmarEnBff('foto'),
};

const dependenciasLogo: DependenciasSubida = { ...dependenciasReales, reducir: prepararLogo };

const dependenciasPanorama: DependenciasSubida = {
  reducir: (archivo) =>
    reducirEnNavegador(archivo, LADO_MAXIMO_PANORAMA, (ancho, alto) => {
      if (!esProporcionPanoramica(ancho, alto)) throw new ErrorMedia('PANORAMA_PROPORCION');
    }),
  firmar: firmarEnBff,
  subir: subirAR2,
  confirmar: confirmarEnBff('panorama'),
};
