'use client';

import { useEffect } from 'react';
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
  useFuenteEditorialTrasCarga();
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

/**
 * Activa Cinzel (`html.fuente-editorial`, ver globals.css) cuando la página terminó de cargar: la
 * fuente se pide fuera del camino crítico y los títulos cambian desde la serif de respaldo, que ya
 * tiene sus métricas.
 */
function useFuenteEditorialTrasCarga() {
  useEffect(() => {
    const activar = () => document.documentElement.classList.add('fuente-editorial');
    if (document.readyState === 'complete') {
      activar();
      return;
    }
    window.addEventListener('load', activar, { once: true });
    return () => window.removeEventListener('load', activar);
  }, []);
}
