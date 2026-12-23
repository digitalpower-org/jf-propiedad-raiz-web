import { describe, expect, it, vi } from 'vitest';
import type { Foto } from '@jf/shared-types';
import {
  ErrorMedia,
  ErrorSubida,
  confirmarConReintentos,
  esProporcionPanoramica,
  reintentarPanorama,
  subirPanorama,
  dimensionesReducidas,
  LADO_MAXIMO_PANORAMA,
  hacerPortada,
  mensajeErrorMedia,
  moverFoto,
  quitarFoto,
  subirFoto,
  type DependenciasSubida,
} from './admin-fotos';

const foto = (id: string): Foto => ({ derivados: [{ clave: `${id}-320.webp`, ancho: 320 }] });
const ids = (fotos: readonly Foto[]) => fotos.map((f) => f.derivados[0]!.clave.split('-')[0]);
const FOTOS = [foto('a'), foto('b'), foto('c')];

describe('dimensionesReducidas (AC4.2.9)', () => {
  it('AC7.5.2 | una panorámica conserva 2:1 con hasta 4096 px de ancho', () => {
    expect(dimensionesReducidas(8192, 4096, LADO_MAXIMO_PANORAMA)).toEqual({
      ancho: 4096,
      alto: 2048,
    });
    expect(dimensionesReducidas(3000, 1500, LADO_MAXIMO_PANORAMA)).toEqual({
      ancho: 3000,
      alto: 1500,
    });
  });

  it('reduce el lado mayor a 2048 manteniendo la proporción', () => {
    expect(dimensionesReducidas(4000, 3000)).toEqual({ ancho: 2048, alto: 1536 });
    expect(dimensionesReducidas(3000, 4000)).toEqual({ ancho: 1536, alto: 2048 });
  });

  it('nunca amplía una foto pequeña', () => {
    expect(dimensionesReducidas(1200, 900)).toEqual({ ancho: 1200, alto: 900 });
  });
});

describe('orden de las fotos (AC4.2.3, AC4.2.5, AC4.2.7)', () => {
  it('mueve antes y después sin salirse de los extremos', () => {
    expect(ids(moverFoto(FOTOS, 1, -1))).toEqual(['b', 'a', 'c']);
    expect(ids(moverFoto(FOTOS, 1, 1))).toEqual(['a', 'c', 'b']);
    expect(ids(moverFoto(FOTOS, 0, -1))).toEqual(['a', 'b', 'c']);
    expect(ids(moverFoto(FOTOS, 2, 1))).toEqual(['a', 'b', 'c']);
  });

  it('«Establecer como portada» la lleva al primer lugar sin desordenar las demás', () => {
    expect(ids(hacerPortada(FOTOS, 2))).toEqual(['c', 'a', 'b']);
  });

  it('al quitar la portada, la siguiente pasa a serlo', () => {
    expect(ids(quitarFoto(FOTOS, 0))).toEqual(['b', 'c']);
  });

  it('no modifica el arreglo original', () => {
    moverFoto(FOTOS, 0, 1);
    hacerPortada(FOTOS, 2);
    quitarFoto(FOTOS, 1);
    expect(ids(FOTOS)).toEqual(['a', 'b', 'c']);
  });
});

describe('mensajeErrorMedia (AC4.2.10)', () => {
  it('traduce los códigos del backend a español con los límites', () => {
    expect(mensajeErrorMedia('UNSUPPORTED_MEDIA')).toBe(
      'Formato no admitido. Use fotos JPG, PNG o WebP.',
    );
    expect(mensajeErrorMedia('IMAGE_TOO_LARGE')).toBe(
      'La foto es demasiado grande: debe pesar como máximo 10 MB.',
    );
    expect(mensajeErrorMedia('IMAGE_TOO_SMALL')).toBe(
      'La foto es muy pequeña: su lado mayor debe medir al menos 800 px.',
    );
  });

  it('nunca muestra el código crudo', () => {
    expect(mensajeErrorMedia('INTERNAL')).toBe('No se pudo subir la foto. Intente de nuevo.');
    expect(mensajeErrorMedia(undefined)).not.toMatch(/[A-Z_]{5,}/);
  });
});

function dependencias(over: Partial<DependenciasSubida> = {}): DependenciasSubida {
  return {
    reducir: vi.fn(async (f: File) => f),
    firmar: vi.fn(async () => ({ url: 'https://r2.test/put', key: 'pending/x.jpg' })),
    subir: vi.fn(async (_url: string, _b: Blob, onProgreso: (p: number) => void) => {
      onProgreso(100);
    }),
    confirmar: vi.fn(async () => ({ derivados: [{ clave: 'x-320.webp', ancho: 320, alto: 240 }] })),
    ...over,
  };
}

const archivo = new File(['x'], 'casa.jpg', { type: 'image/jpeg' });

describe('subirFoto (AC4.2.1, AC4.2.6)', () => {
  it('reduce, firma, sube y confirma, informando el progreso', async () => {
    const deps = dependencias();
    const progreso = vi.fn();
    const resultado = await subirFoto(archivo, progreso, deps);
    expect(resultado).toEqual({ derivados: [{ clave: 'x-320.webp', ancho: 320, alto: 240 }] });
    expect(deps.firmar).toHaveBeenCalledWith('casa.jpg', 'image/jpeg');
    expect(deps.subir).toHaveBeenCalledWith('https://r2.test/put', archivo, expect.any(Function));
    expect(deps.confirmar).toHaveBeenCalledWith('pending/x.jpg');
    expect(progreso).toHaveBeenCalledWith(100);
  });

  it('si falla la subida, el error indica la etapa y el mensaje en español', async () => {
    const deps = dependencias({
      subir: vi.fn(async () => {
        throw new Error('red');
      }),
    });
    const error = await subirFoto(archivo, () => {}, deps).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorSubida);
    expect((error as ErrorSubida).etapa).toBe('subida');
    expect((error as ErrorSubida).message).toBe('No se pudo subir la foto. Intente de nuevo.');
  });

  it('si falla la confirmación, devuelve la clave para reintentar sin volver a subir', async () => {
    const deps = dependencias({
      confirmar: vi.fn(async () => {
        throw Object.assign(new Error('x'), { code: 'IMAGE_TOO_SMALL' });
      }),
    });
    const error = (await subirFoto(archivo, () => {}, deps).catch(
      (e: unknown) => e,
    )) as ErrorSubida;
    expect(error.etapa).toBe('confirmacion');
    expect(error.key).toBe('pending/x.jpg');
    expect(error.message).toMatch(/800 px/);
    expect(deps.subir).toHaveBeenCalledTimes(1);
  });
});

describe('confirmarConReintentos (AC1.9.15)', () => {
  it('reintenta con la misma clave hasta tres veces', async () => {
    const confirmar = vi
      .fn()
      .mockRejectedValueOnce(new Error('500'))
      .mockRejectedValueOnce(new Error('500'))
      .mockResolvedValueOnce({ derivados: [] });
    await expect(confirmarConReintentos('pending/x.jpg', confirmar)).resolves.toEqual({
      derivados: [],
    });
    expect(confirmar).toHaveBeenCalledTimes(3);
    expect(confirmar).toHaveBeenNthCalledWith(3, 'pending/x.jpg');
  });

  it('no reintenta errores de validación (no se arreglan solos)', async () => {
    const confirmar = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('x'), { code: 'UNSUPPORTED_MEDIA' }));
    await expect(confirmarConReintentos('k', confirmar)).rejects.toMatchObject({
      code: 'UNSUPPORTED_MEDIA',
    });
    expect(confirmar).toHaveBeenCalledTimes(1);
  });

  it('tras tres fallos se rinde', async () => {
    const confirmar = vi.fn().mockRejectedValue(new Error('500'));
    await expect(confirmarConReintentos('k', confirmar)).rejects.toThrow('500');
    expect(confirmar).toHaveBeenCalledTimes(3);
  });
});

describe('panorámicas 360° (AC4.3.3, AC4.3.5)', () => {
  it('2:1 con la misma tolerancia de ±1 % que el backend', () => {
    expect(esProporcionPanoramica(4000, 2000)).toBe(true);
    expect(esProporcionPanoramica(2048, 1024)).toBe(true);
    expect(esProporcionPanoramica(4040, 2000)).toBe(true);
    expect(esProporcionPanoramica(4100, 2000)).toBe(false);
    expect(esProporcionPanoramica(4000, 3000)).toBe(false);
    expect(esProporcionPanoramica(0, 0)).toBe(false);
  });

  it('mensajes en español que hablan de la panorámica', () => {
    expect(mensajeErrorMedia('PANORAMA_PROPORCION', 'panorama')).toBe(
      'La panorámica debe tener proporción 2:1: el ancho, el doble del alto.',
    );
    expect(mensajeErrorMedia('UNSUPPORTED_MEDIA', 'panorama')).toBe(
      'Formato no admitido. Las panorámicas deben ser JPG.',
    );
    expect(mensajeErrorMedia('IMAGE_TOO_LARGE', 'panorama')).toMatch(/^La panorámica es demasiado/);
    expect(mensajeErrorMedia('IMAGE_TOO_SMALL', 'panorama')).toMatch(/^La panorámica es muy/);
    expect(mensajeErrorMedia(undefined, 'panorama')).toBe(
      'No se pudo subir la panorámica. Intente de nuevo.',
    );
  });

  it('una imagen que no es 2:1 se rechaza antes de pedir la URL de subida', async () => {
    const deps = dependencias({
      reducir: vi.fn(async () => {
        throw new ErrorMedia('PANORAMA_PROPORCION');
      }),
    });
    const error = (await subirPanorama(archivo, () => {}, deps).catch(
      (e: unknown) => e,
    )) as ErrorSubida;
    expect(error).toBeInstanceOf(ErrorSubida);
    expect(error.etapa).toBe('subida');
    expect(error.message).toMatch(/2:1/);
    expect(deps.firmar).not.toHaveBeenCalled();
  });

  it('sube y confirma con el mismo flujo que las fotos', async () => {
    const deps = dependencias();
    await expect(subirPanorama(archivo, () => {}, deps)).resolves.toEqual({
      derivados: [{ clave: 'x-320.webp', ancho: 320, alto: 240 }],
    });
    expect(deps.confirmar).toHaveBeenCalledWith('pending/x.jpg');
  });

  it('el reintento confirma la misma clave y no reintenta un error de validación', async () => {
    const confirmar = vi.fn(async () => {
      throw new ErrorMedia('PANORAMA_PROPORCION');
    });
    const error = (await reintentarPanorama('pending/p.jpg', { confirmar }).catch(
      (e: unknown) => e,
    )) as ErrorSubida;
    expect(error.etapa).toBe('confirmacion');
    expect(error.key).toBe('pending/p.jpg');
    expect(confirmar).toHaveBeenCalledTimes(1);
  });
});

describe('subirPanorama con la comprobación real del navegador (AC4.3.5)', () => {
  it('una imagen 4:3 se rechaza al leerla, sin pedir URL de subida, y libera la imagen', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 4000, height: 3000, close })),
    );
    try {
      const error = (await subirPanorama(archivo, () => {}).catch(
        (e: unknown) => e,
      )) as ErrorSubida;
      expect(error).toBeInstanceOf(ErrorSubida);
      expect(error.message).toBe(
        'La panorámica debe tener proporción 2:1: el ancho, el doble del alto.',
      );
      expect(close).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('archivos que el navegador no puede abrir (AC4.2.10)', () => {
  const subirIlegible = async (nombre: string, type: string, subir = subirFoto) => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new DOMException('The source image could not be decoded.', 'InvalidStateError');
      }),
    );
    try {
      return await subir(new File(['x'], nombre, { type }), () => {}).catch((e: unknown) => e);
    } finally {
      vi.unstubAllGlobals();
    }
  };

  it.each([
    ['iphone.heic', 'image/heic'],
    ['iphone.heic', ''], // Windows y Linux no reconocen el tipo de un HEIC
    ['escritura.pdf', 'application/pdf'],
  ])('%s (%s) dice qué formatos usar, no «intente de nuevo»', async (nombre, type) => {
    expect(await subirIlegible(nombre, type)).toMatchObject({
      message: 'Formato no admitido. Use fotos JPG, PNG o WebP.',
    });
  });

  it('una panorámica en HEIC pide JPG', async () => {
    expect(await subirIlegible('360.heic', 'image/heic', subirPanorama)).toMatchObject({
      message: 'Formato no admitido. Las panorámicas deben ser JPG.',
    });
  });

  it('un JPG que falla al abrirse conserva el mensaje de reintentar', async () => {
    expect(await subirIlegible('foto.jpg', 'image/jpeg')).toMatchObject({
      message: 'No se pudo subir la foto. Intente de nuevo.',
    });
  });
});
