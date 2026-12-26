'use client';

import { usePathname } from 'next/navigation';
import NavbarClient from '@/components/catalog/NavbarClient';
import WhatsAppFlotante from '@/components/WhatsAppFlotante';
import { FranjaVolver } from '@/components/VolverMovil';
import type { Locale } from '@/i18n/config';
import { paginaSuperior } from '@/lib/pagina-superior';
import { RUTA_ADMIN } from '@/lib/ruta-admin';

/**
 * `pie` llega ya renderizado desde el layout (componente de servidor): importarlo aquí lo
 * metería en el JS de cliente de todas las páginas.
 */
export default function LayoutWrapper({
  children,
  locale,
  pie,
}: {
  children: React.ReactNode;
  locale: Locale;
  pie: React.ReactNode;
}) {
  const pathname = usePathname() ?? '';
  if (RUTA_ADMIN.test(pathname)) return <>{children}</>;
  const superior = paginaSuperior(pathname);
  return (
    <>
      <NavbarClient locale={locale} />
      {superior && <FranjaVolver destino={superior} locale={locale} />}
      {children}
      {pie}
      <WhatsAppFlotante />
    </>
  );
}
