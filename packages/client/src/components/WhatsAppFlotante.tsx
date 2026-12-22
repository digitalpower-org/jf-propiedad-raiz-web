'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { WhatsappLogoIcon } from '@phosphor-icons/react/ssr';
import { getWhatsAppNumber, buildWhatsAppUrl } from '@/lib/whatsapp';
import { mensajeWhatsAppGeneral } from '@/lib/whatsapp-mensajes';

import styles from './WhatsAppFlotante.module.css';

/**
 * Rutas con su propia acción principal fija: la ficha ya tiene la barra inferior con el único
 * botón de WhatsApp de la página (US2.5) y la consignación tiene su formulario (AC7.1.7).
 */
const SIN_FLOTANTE =
  /^\/[^/]+\/(propiedad|property|consigne-su-propiedad|list-your-property)(\/|$)/;

/** Atributo que marca el pie del sitio (Footer); con el pie a la vista se oculta el botón: el pie trae el suyo. */
const ATRIBUTO_PIE = 'data-pie-sitio';

/**
 * Botón fijo de WhatsApp para pantallas táctiles y angostas (DESIGN-SYSTEM principios 3 y 4,
 * AC7.1.6, AC7.1.7). Desde 1200 px el WhatsApp ya está en la barra de navegación y el CSS lo oculta.
 */
export default function WhatsAppFlotante() {
  const t = useTranslations('footer');
  const idioma = useLocale() === 'en' ? 'en' : 'es';
  const pathname = usePathname() ?? '';
  const numero = getWhatsAppNumber();
  const [pieVisible, setPieVisible] = useState(false);

  useEffect(() => {
    const pie = document.querySelector(`[${ATRIBUTO_PIE}]`);
    if (!pie || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(([entrada]) =>
      setPieVisible(entrada?.isIntersecting ?? false),
    );
    observador.observe(pie);
    return () => observador.disconnect();
  }, [pathname]);

  if (!numero || SIN_FLOTANTE.test(pathname)) return null;

  return (
    <a
      href={buildWhatsAppUrl({ number: numero, message: mensajeWhatsAppGeneral(idioma) })}
      className={styles.boton}
      data-oculto={pieVisible || undefined}
      aria-hidden={pieVisible || undefined}
      tabIndex={pieVisible ? -1 : undefined}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('whatsappText')}
      data-testid="whatsapp-flotante"
    >
      <WhatsappLogoIcon size={26} weight="fill" aria-hidden="true" />
    </a>
  );
}
