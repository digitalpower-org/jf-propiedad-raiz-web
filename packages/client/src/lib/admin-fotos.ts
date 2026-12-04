/**
 * Fotos del editor de inmuebles (US4.2): orden y portada, mensajes de error en español, reducción
 * previa en el navegador (AC4.2.9) y subida por URL presignada + confirmación (US1.8/US1.9).
 */
import type { Foto } from '@jf/shared-types';
import { httpClient } from './http-client';

export const LADO_MAXIMO = 2048;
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

/** Mensajes en español con los límites; nunca el código crudo (AC4.2.10). */
export function mensajeErrorMedia(code: string | undefined): string {
  switch (code) {
    case 'UNSUPPORTED_MEDIA':
      return 'Formato no admitido. Use fotos JPG, PNG o WebP.';
    case 'IMAGE_TOO_LARGE':
      return 'La foto es demasiado grande: debe pesar como máximo 10 MB.';
    case 'IMAGE_TOO_SMALL':
      return 'La foto es muy pequeña: su lado mayor debe medir al menos 800 px.';
    default:
      return 'No se pudo subir la foto. Intente de nuevo.';
  }
}

const ERRORES_DEFINITIVOS = new Set(['UNSUPPORTED_MEDIA', 'IMAGE_TOO_LARGE', 'IMAGE_TOO_SMALL']);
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

/** Reduce, pide la URL firmada, sube (con progreso) y confirma una foto (AC4.2.1). */
export async function subirFoto(
  archivo: File,
  onProgreso: (porcentaje: number) => void,
  deps: DependenciasSubida = dependenciasReales,
): Promise<Foto> {
  let key: string;
  try {
    const reducido = await deps.reducir(archivo);
    const firmada = await deps.firmar(reducido.name, reducido.type);
    key = firmada.key;
    await deps.subir(firmada.url, reducido, onProgreso);
  } catch (error) {
    throw new ErrorSubida(mensajeErrorMedia(codigoDe(error)), 'subida');
  }
  try {
    return await confirmarConReintentos(key, deps.confirmar);
  } catch (error) {
    throw new ErrorSubida(mensajeErrorMedia(codigoDe(error)), 'confirmacion', key);
  }
}

/** Reintento de una foto cuya subida terminó pero la confirmación falló (AC4.2.6). */
export async function reintentarConfirmacion(
  key: string,
  deps: Pick<DependenciasSubida, 'confirmar'> = dependenciasReales,
): Promise<Foto> {
  try {
    return await confirmarConReintentos(key, deps.confirmar);
  } catch (error) {
    throw new ErrorSubida(mensajeErrorMedia(codigoDe(error)), 'confirmacion', key);
  }
}

// ---- Implementaciones reales (navegador) ----

/**
 * Reduce el lado mayor a 2048 px y recomprime a JPEG. `createImageBitmap` con
 * `imageOrientation: 'from-image'` aplica la orientación EXIF, y redibujar en un canvas descarta
 * los metadatos (GPS incluido), AC4.2.9 / AC1.9.11.
 */
async function reducirEnNavegador(archivo: File): Promise<File> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  const { ancho, alto } = dimensionesReducidas(imagen.width, imagen.height);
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
    xhr.send(cuerpo);
  });
}

async function confirmarEnBff(key: string): Promise<Foto> {
  const res = await httpClient<Foto>('/api/media/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, recurso: 'foto' }),
  });
  if (!res.success) throw new Error('Respuesta inesperada al confirmar la foto.');
  return { derivados: res.data.derivados };
}

const dependenciasReales: DependenciasSubida = {
  reducir: reducirEnNavegador,
  firmar: firmarEnBff,
  subir: subirAR2,
  confirmar: confirmarEnBff,
};
