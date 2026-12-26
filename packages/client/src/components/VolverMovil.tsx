'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CaretLeftIcon } from '@phosphor-icons/react/ssr';
import type { Locale } from '@/i18n/config';
import { getRoute } from '@/i18n/routes';
import { vieneDe } from '@/lib/historial';
import type { PaginaSuperior } from '@/lib/pagina-superior';
import styles from './VolverMovil.module.css';

interface VolverMovilProps {
  readonly destino: PaginaSuperior;
  readonly locale: Locale;
}

/**
 * Chevron «Volver» de celulares (AC2.1.10). Es un enlace a la página superior; si la persona venía
 * justo de ella, retrocede en el historial para conservar los filtros y la posición del listado.
 */
export function VolverMovil({ destino, locale }: VolverMovilProps) {
  const t = useTranslations();
  const href = getRoute(destino, locale);

  const alPulsar = (evento: MouseEvent<HTMLAnchorElement>) => {
    // Con tecla modificadora el navegador abre otra pestaña: se respeta.
    if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
    if (!vieneDe(href)) return;
    evento.preventDefault();
    window.history.back();
  };

  return (
    <Link
      href={href}
      className={styles.volver}
      aria-label={t('navbar.backTo', { destino: t(`nav.${destino}`) })}
      onClick={alPulsar}
    >
      <CaretLeftIcon size={20} aria-hidden="true" />
    </Link>
  );
}

/** El chevron en su propia franja, bajo el logo: para las páginas sin migas de pan. */
export function FranjaVolver(props: VolverMovilProps) {
  return (
    <div className={styles.franja}>
      <VolverMovil {...props} />
    </div>
  );
}
