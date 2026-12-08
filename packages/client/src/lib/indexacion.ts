/**
 * Interruptor para copias de prueba (por ejemplo la URL `…hosted.app` antes de pasar el dominio):
 * con `NEXT_PUBLIC_NOINDEX=1` ningún buscador debe indexar el sitio. Se fija al compilar, igual
 * que las demás `NEXT_PUBLIC_`: al publicar en el dominio real se quita y se vuelve a desplegar.
 */
import type { Metadata } from 'next';

export function sinIndexar(valor = process.env.NEXT_PUBLIC_NOINDEX): boolean {
  return valor === '1' || valor === 'true';
}

/** Metadatos de la raíz: `noindex, nofollow` en todas las páginas cuando el interruptor está puesto. */
export function robotsDeLaCopia(valor?: string): Pick<Metadata, 'robots'> {
  return sinIndexar(valor) ? { robots: { index: false, follow: false } } : {};
}

/** Cabecera `X-Robots-Tag`: cubre también lo que no es HTML (imágenes, JSON del BFF). */
export function cabecerasDeLaCopia(valor?: string) {
  return sinIndexar(valor)
    ? [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }]
    : [];
}

/**
 * `robots` de una página que decide si se indexa (ficha, servicios, Nosotros…). Next reemplaza el
 * `robots` de la raíz por el de la página, así que el interruptor de la copia se vuelve a aplicar
 * aquí: si está puesto, `noindex, nofollow` gana sobre lo que decida la página.
 */
export function robotsDePagina(indexar: boolean, valor?: string): NonNullable<Metadata['robots']> {
  return sinIndexar(valor) ? { index: false, follow: false } : { index: indexar, follow: true };
}
