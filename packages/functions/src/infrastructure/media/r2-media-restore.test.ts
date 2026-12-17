import { NoSuchKey, NotFound } from '@aws-sdk/client-s3';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DerivadosArchivadosRequest } from '../../application/ports/media-storage';
import { ApiError } from '../../domain/errors/api-error';
import { errorCode } from '../../domain/errors/errorCatalog';
import { createR2MediaStorage } from './r2-media-storage';

const r2 = vi.hoisted(() => ({ head: vi.fn(), copy: vi.fn(), del: vi.fn() }));
vi.mock('../storage/r2-storage', () => ({ ...r2, r2Transicion: r2 }));

const media = createR2MediaStorage({ validarImagen: vi.fn(), generarDerivados: vi.fn() });
const request: DerivadosArchivadosRequest = {
  claves: { foto: ['foto.webp'], panorama: ['inicio.webp', 'ultimo.webp'] },
  antesDeSolicitarR2: async () => {},
};
const foto = 'foto/foto.webp';
const panorama = 'panorama/inicio.webp';
const ultimo = 'panorama/ultimo.webp';
const objetos = new Map<string, string>();

async function copiarObjeto(source: string, target: string): Promise<void> {
  const bytes = objetos.get(source);
  if (bytes === undefined)
    throw new NotFound({ message: source, $metadata: { httpStatusCode: 404 } });
  objetos.set(target, bytes);
}

beforeEach(() => {
  vi.resetAllMocks();
  objetos.clear();
  objetos.set(`softdeleted/${foto}`, 'foto archivada');
  objetos.set(`softdeleted/${panorama}`, 'panorama inicial');
  objetos.set(`softdeleted/${ultimo}`, 'panorama final');
  r2.head.mockImplementation(async (key: string) => {
    const bytes = objetos.get(key);
    if (bytes === undefined)
      throw new NotFound({ message: key, $metadata: { httpStatusCode: 404 } });
    return { contentLength: Buffer.byteLength(bytes) };
  });
  r2.copy.mockImplementation(copiarObjeto);
  r2.del.mockImplementation(async (key: string) => {
    objetos.delete(key);
  });
});

describe('restaurarDerivados', () => {
  it('detiene las copias y no purga si un archivo desaparece después de comprobar el conjunto', async () => {
    const error = new NoSuchKey({
      message: 'origen',
      $metadata: { attempts: 1, httpStatusCode: 404 },
    });
    r2.copy.mockImplementationOnce(copiarObjeto).mockRejectedValueOnce(error);
    await expect(media.restaurarDerivados(request)).rejects.toMatchObject({
      code: errorCode.conflict,
    });
    expect(objetos.get(`derivados/${foto}`)).toBe('foto archivada');
    expect(objetos.has(`derivados/${ultimo}`)).toBe(false);
    expect(r2.del).not.toHaveBeenCalled();
  });
  it('si falta el último panorama, devuelve CONFLICT sin iniciar ninguna copia', async () => {
    objetos.delete(`softdeleted/${ultimo}`);
    objetos.set(`derivados/${foto}`, 'foto anterior');
    const antes = new Map(objetos);

    const error = await media.restaurarDerivados(request).catch((motivo: unknown) => motivo);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: errorCode.conflict });
    expect(r2.copy).not.toHaveBeenCalled();
    expect(objetos).toEqual(antes);
  });

  it.each([
    Object.assign(new Error('permiso'), { name: 'AccessDenied' }),
    Object.assign(new Error('transporte'), { name: 'TimeoutError' }),
    Object.assign(new Error('configuración'), {
      name: 'NoSuchBucket',
      $metadata: { httpStatusCode: 404 },
    }),
  ])('propaga $name sin convertirlo en ausencia ni enviar otra solicitud', async (error) => {
    r2.head.mockRejectedValueOnce(error);

    await expect(media.restaurarDerivados(request)).rejects.toBe(error);

    expect(r2.head).toHaveBeenCalledTimes(1);
    expect(r2.copy).not.toHaveBeenCalled();
    expect(r2.del).not.toHaveBeenCalled();
  });

  it('recupera ambos recursos sin purgar sus archivos', async () => {
    const archivos = new Map(objetos);
    objetos.set(`derivados/${foto}`, 'foto anterior');

    await media.restaurarDerivados(request);

    expect(objetos).toEqual(
      new Map([
        ...archivos,
        [`derivados/${foto}`, 'foto archivada'],
        [`derivados/${panorama}`, 'panorama inicial'],
        [`derivados/${ultimo}`, 'panorama final'],
      ]),
    );
  });

  it('preserva todos los archivos y no copia la siguiente clave si falla la segunda copia', async () => {
    const archivos = new Map(objetos);
    const fallo = new Error('resultado indeterminado');
    r2.copy.mockImplementation(async (source: string, target: string) => {
      if (source === `softdeleted/${panorama}`) throw fallo;
      await copiarObjeto(source, target);
    });

    await expect(media.restaurarDerivados(request)).rejects.toBe(fallo);

    expect(r2.copy).toHaveBeenCalledTimes(2);
    expect(objetos).toEqual(new Map([...archivos, [`derivados/${foto}`, 'foto archivada']]));
  });

  it.each([0, 1, 3, 4])(
    'no emite más solicitudes si la guardia rechaza tras %i',
    async (limite) => {
      let permitidas = 0;
      const vencido = new ApiError(errorCode.conflict, 'Lease vencido');
      const antesDeSolicitarR2 = async () => {
        await Promise.resolve();
        if (permitidas === limite) throw vencido;
        permitidas++;
      };

      await expect(media.restaurarDerivados({ ...request, antesDeSolicitarR2 })).rejects.toBe(
        vencido,
      );

      expect(r2.head).toHaveBeenCalledTimes(Math.min(limite, 3));
      expect(r2.copy).toHaveBeenCalledTimes(Math.max(0, limite - 3));
      expect(r2.del).not.toHaveBeenCalled();
    },
  );
});

describe('purgarDerivadosArchivados', () => {
  it('elimina solo archivos del manifiesto aunque uno ya no exista', async () => {
    objetos.delete(`softdeleted/${ultimo}`);
    objetos.set(`derivados/${foto}`, 'foto publicada');
    objetos.set('softdeleted/foto/otra.webp', 'archivo ajeno');

    await media.purgarDerivadosArchivados(request);

    expect(objetos).toEqual(
      new Map([
        [`derivados/${foto}`, 'foto publicada'],
        ['softdeleted/foto/otra.webp', 'archivo ajeno'],
      ]),
    );
    expect(r2.head).not.toHaveBeenCalled();
    expect(r2.copy).not.toHaveBeenCalled();
  });

  it('no elimina la siguiente clave si vence la guardia entre borrados', async () => {
    const vencido = new ApiError(errorCode.conflict, 'Lease vencido');
    const antesDeSolicitarR2 = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValue(vencido);

    await expect(media.purgarDerivadosArchivados({ ...request, antesDeSolicitarR2 })).rejects.toBe(
      vencido,
    );

    expect(objetos).toEqual(
      new Map([
        [`softdeleted/${panorama}`, 'panorama inicial'],
        [`softdeleted/${ultimo}`, 'panorama final'],
      ]),
    );
  });

  it('propaga el error de borrado sin intentar borrar la siguiente clave', async () => {
    const error = new Error('borrado indeterminado');
    r2.del.mockRejectedValueOnce(error);

    await expect(media.purgarDerivadosArchivados(request)).rejects.toBe(error);

    expect(r2.del).toHaveBeenCalledTimes(1);
  });
});

it.each(['restaurarDerivados', 'purgarDerivadosArchivados'] as const)(
  '%s no ejecuta guardia ni solicitudes con un manifiesto vacío',
  async (operacion) => {
    const antesDeSolicitarR2 = vi.fn().mockRejectedValue(new Error('guardia inesperada'));

    await media[operacion]({ claves: { foto: [], panorama: [] }, antesDeSolicitarR2 });

    expect(antesDeSolicitarR2).not.toHaveBeenCalled();
    for (const metodo of Object.values(r2)) expect(metodo).not.toHaveBeenCalled();
  },
);
