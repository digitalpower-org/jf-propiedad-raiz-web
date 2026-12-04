/** Carpeta de R2 donde el backend guarda cada tipo de derivado (r2-media-storage.ts). */
export type RecursoMedia = 'foto' | 'panorama';

/**
 * URL pública de un derivado de imagen. El backend guarda los WebP en `derivados/<recurso>/<clave>`
 * y devuelve solo `<clave>`; el dominio público de R2 (en local, MinIO con lectura pública) va en
 * `NEXT_PUBLIC_MEDIA_BASE_URL`. Sin esa variable devuelve una ruta relativa al sitio.
 */
export function urlMedia(clave: string, recurso: RecursoMedia = 'foto'): string {
  const base = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const ruta = `derivados/${recurso}/${clave.replace(/^\/+/, '')}`;
  return base ? `${base}/${ruta}` : `/${ruta}`;
}

interface DerivadoConClave {
  readonly clave: string;
  readonly ancho: number;
}

/** `srcset` con todos los derivados de una imagen, de menor a mayor ancho (AC7.3.1). */
export function srcsetMedia(
  derivados: readonly DerivadoConClave[],
  recurso: RecursoMedia = 'foto',
): string {
  return [...derivados]
    .sort((a, b) => a.ancho - b.ancho)
    .map((d) => `${urlMedia(d.clave, recurso)} ${d.ancho}w`)
    .join(', ');
}

/**
 * Derivado más grande que no pasa de `anchoMax` (el `src` de respaldo cuando el navegador ignora
 * `srcset`). Si todos son más grandes, devuelve el más pequeño.
 */
export function derivadoHasta<T extends DerivadoConClave>(
  derivados: readonly T[],
  anchoMax: number,
): T | undefined {
  const ordenados = [...derivados].sort((a, b) => a.ancho - b.ancho);
  return ordenados.filter((d) => d.ancho <= anchoMax).at(-1) ?? ordenados[0];
}
