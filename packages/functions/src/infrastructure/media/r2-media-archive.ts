import { NoSuchKey, NotFound, S3ServiceException } from '@aws-sdk/client-s3';
import type {
  ArchivarDerivadosRequest,
  ArchivarDerivadosResult,
  ClavesMedia,
  DerivadoFaltante,
  DerivadosArchivadosRequest,
} from '../../application/ports/media-storage';
import { ApiError } from '../../domain/errors/api-error';
import { errorCode } from '../../domain/errors/errorCatalog';
import { head, r2Transicion, type HeadObjectResult } from '../storage/r2-storage';
import { R2_PREFIX_DERIVADOS, R2_PREFIX_SOFTDELETED } from './constants';

export async function headSiExiste(
  key: string,
  leer = head,
): Promise<HeadObjectResult | undefined> {
  try {
    return await leer(key);
  } catch (error) {
    if (error instanceof NotFound || error instanceof NoSuchKey) return undefined;
    throw error;
  }
}

async function copiarSiExiste(origen: string, destino: string): Promise<boolean> {
  try {
    await r2Transicion.copy(origen, destino);
    return true;
  } catch (error) {
    if (
      error instanceof S3ServiceException &&
      error.name === 'NoSuchKey' &&
      error.$metadata.httpStatusCode === 404 &&
      error.$metadata.attempts === 1
    )
      return false;
    throw error;
  }
}

export async function archivarDerivados({
  claves,
  recurso,
  modo,
  antesDeSolicitarR2,
}: ArchivarDerivadosRequest): Promise<ArchivarDerivadosResult> {
  async function existe(key: string): Promise<boolean> {
    await antesDeSolicitarR2();
    return (await headSiExiste(key, r2Transicion.head)) !== undefined;
  }

  const reutilizarArchivo = modo === 'reintento-con-vencimiento';
  const faltantes: DerivadoFaltante[] = [];
  for (const clave of claves) {
    const origen = `${R2_PREFIX_DERIVADOS}${recurso}/${clave}`;
    const archivo = `${R2_PREFIX_SOFTDELETED}${recurso}/${clave}`;
    if (reutilizarArchivo && (await existe(archivo))) continue;
    if (await existe(origen)) {
      await antesDeSolicitarR2();
      if (await copiarSiExiste(origen, archivo)) continue;
    }
    const residual = !reutilizarArchivo && (await existe(archivo));
    faltantes.push({ clave, motivo: residual ? 'sin-fuente-verificable' : 'ausente' });
  }
  return { faltantes };
}

function rutasDeDerivados({ foto, panorama }: ClavesMedia): readonly string[] {
  return [...foto.map((clave) => `foto/${clave}`), ...panorama.map((clave) => `panorama/${clave}`)];
}

export async function restaurarDerivados(request: DerivadosArchivadosRequest): Promise<void> {
  const { claves, antesDeSolicitarR2 } = request;
  const rutas = rutasDeDerivados(claves);
  const faltaArchivo = () =>
    new ApiError(errorCode.conflict, 'Falta un derivado archivado para restaurar');
  for (const ruta of rutas) {
    await antesDeSolicitarR2();
    if (!(await headSiExiste(`${R2_PREFIX_SOFTDELETED}${ruta}`, r2Transicion.head))) {
      throw faltaArchivo();
    }
  }
  for (const ruta of rutas) {
    await antesDeSolicitarR2();
    if (!(await copiarSiExiste(`${R2_PREFIX_SOFTDELETED}${ruta}`, `${R2_PREFIX_DERIVADOS}${ruta}`)))
      throw faltaArchivo();
  }
}

async function borrarDerivados(
  request: DerivadosArchivadosRequest,
  prefijo: typeof R2_PREFIX_DERIVADOS | typeof R2_PREFIX_SOFTDELETED,
): Promise<void> {
  for (const ruta of rutasDeDerivados(request.claves)) {
    await request.antesDeSolicitarR2();
    await r2Transicion.del(`${prefijo}${ruta}`);
  }
}

export const purgarDerivadosArchivados = (request: DerivadosArchivadosRequest) =>
  borrarDerivados(request, R2_PREFIX_SOFTDELETED);

export const limpiarOriginales = (request: DerivadosArchivadosRequest) =>
  borrarDerivados(request, R2_PREFIX_DERIVADOS);
