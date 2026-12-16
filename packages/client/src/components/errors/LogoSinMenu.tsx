'use client';

import { usePathname } from 'next/navigation';
import { LOGO_ALTO, LOGO_ANCHO, LOGO_SRC } from '@/lib/logo';
import { RUTA_ADMIN } from '@/lib/ruta-admin';

import styles from './ErrorScreen.module.css';

/**
 * Logo de la marca en las páginas de error y 404. En el sitio público ya está el menú con el logo,
 * así que solo se pinta donde no hay menú: el panel (`/admin`) o, con `siempre`, `global-error`,
 * que reemplaza todo el layout.
 *
 * Los límites de error se cargan en todas las páginas: por eso un `<img>` simple y solo módulos
 * mínimos (sin `next/image` ni `LayoutWrapper`), para no sumar JS al presupuesto (PERFORMANCE.md).
 */
export function LogoSinMenu({ siempre = false }: { readonly siempre?: boolean }) {
  const pathname = usePathname() ?? '';
  if (!siempre && !RUTA_ADMIN.test(pathname)) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- ver comentario del componente
    <img
      src={LOGO_SRC}
      alt="JF Propiedad Raíz"
      width={LOGO_ANCHO}
      height={LOGO_ALTO}
      className={styles.logo}
    />
  );
}
