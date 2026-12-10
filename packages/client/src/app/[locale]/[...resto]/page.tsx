import { notFound } from 'next/navigation';

/**
 * Cualquier ruta que no existe dentro de un idioma (`/es/pagina-inexistente`) cae aquí y muestra
 * la 404 del sitio (`[locale]/not-found.tsx`), con menú, pie e idioma. Sin esta ruta, Next
 * respondía con su 404 genérica en inglés y sin el diseño del sitio.
 */
export default function RutaInexistente(): never {
  notFound();
}
