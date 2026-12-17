'use client';

import { usePathname } from 'next/navigation';
import NavbarClient from '@/components/catalog/NavbarClient';
import WhatsAppFlotante from '@/components/WhatsAppFlotante';
import type { Locale } from '@/i18n/config';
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
  return (
    <>
      <NavbarClient locale={locale} />
      {children}
      {pie}
      <WhatsAppFlotante />
    </>
  );
}
