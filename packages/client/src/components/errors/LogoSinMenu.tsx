'use client';

import { usePathname } from 'next/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { RUTA_ADMIN } from '@/components/catalog/LayoutWrapper';

import styles from './ErrorScreen.module.css';

/**
 * Logo de la marca en las páginas de error y 404. En el sitio público ya está el menú con el logo,
 * así que solo se pinta donde no hay menú: el panel (`/admin`) o, con `siempre`, `global-error`,
 * que reemplaza todo el layout.
 */
export function LogoSinMenu({ siempre = false }: { readonly siempre?: boolean }) {
  const pathname = usePathname() ?? '';
  if (!siempre && !RUTA_ADMIN.test(pathname)) return null;
  return <BrandLogo className={styles.logo} alt="JF Propiedad Raíz" priority />;
}
