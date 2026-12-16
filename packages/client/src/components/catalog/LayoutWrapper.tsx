'use client';

import { usePathname } from 'next/navigation';
import NavbarClient from '@/components/catalog/NavbarClient';
import Footer from '@/components/Footer';
import WhatsAppFlotante from '@/components/WhatsAppFlotante';
import type { Locale } from '@/i18n/config';
import { RUTA_ADMIN } from '@/lib/ruta-admin';

export default function LayoutWrapper({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: Locale;
}) {
  const pathname = usePathname() ?? '';
  if (RUTA_ADMIN.test(pathname)) return <>{children}</>;
  return (
    <>
      <NavbarClient locale={locale} />
      {children}
      <Footer locale={locale} />
      <WhatsAppFlotante />
    </>
  );
}
