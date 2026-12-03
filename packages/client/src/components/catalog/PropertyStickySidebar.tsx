'use client';
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { WhatsappLogoIcon } from '@phosphor-icons/react/ssr';
import { buildWhatsAppUrl, getWhatsAppNumber } from '@/lib/whatsapp';
import type { PropertyDetail } from '@jf/shared-types';
import { getOperacionLabel } from './property-card-utils';
import styles from './PropertyStickySidebar.module.css';

interface PropertyStickySidebarProps {
  readonly property: PropertyDetail;
  readonly locale: 'es' | 'en';
}

const priceFormatter = (locale: 'es' | 'en', precio: number) =>
  new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(precio);

export function PropertyStickySidebar({ property, locale }: PropertyStickySidebarProps) {
  const t = useTranslations('property');
  const barRef = useRef<HTMLElement>(null);

  // En móvil la barra es fija y tapa el final de la página: se reserva su altura.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const reserve = () => {
      const fixed = getComputedStyle(bar).position === 'fixed';
      document.body.style.paddingBottom = fixed ? `${bar.offsetHeight}px` : '';
    };
    reserve();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reserve);
    observer?.observe(bar);
    window.addEventListener('resize', reserve);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', reserve);
      document.body.style.paddingBottom = '';
    };
  }, []);

  const numero = getWhatsAppNumber();
  const whatsappUrl =
    numero &&
    buildWhatsAppUrl({
      number: numero,
      message: t('whatsappMessage', {
        codigo: property.codigo,
        titulo: property.titulo[locale] ?? '',
      }),
    });

  const operacionLabel = getOperacionLabel(property.operacion, locale);
  const formattedPrice = priceFormatter(locale, property.precio);
  const isRent = property.operacion === 'ALQUILER';

  return (
    <aside ref={barRef} className={styles.sidebar} aria-label={t('contactAgent')}>
      <div className={styles.priceBlock}>
        <span className={styles.operationTag}>{operacionLabel}</span>
        <div className={styles.priceRow}>
          <span className={styles.price}>{formattedPrice}</span>
          {isRent && <span className={styles.period}>{locale === 'es' ? '/ mes' : '/ month'}</span>}
        </div>
        {property.administracion && (
          <p className={styles.adminFee}>
            {t('adminFee')}:{' '}
            {priceFormatter(locale, Number(property.administracion.replace(/\./g, '')))}
            {isRent ? (locale === 'es' ? '/ mes' : '/ month') : ''}
          </p>
        )}
      </div>

      <div className={styles.actions}>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            className={styles.whatsappBtn}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('contactAgent')}
          >
            <WhatsappLogoIcon className={styles.whatsappIcon} size="1em" aria-hidden="true" />
            <span className={styles.labelLargo}>{t('contactAgent')}</span>
            <span className={styles.labelCorto} aria-hidden="true">
              {t('contactShort')}
            </span>
          </a>
        )}
      </div>

      {property.predial && (
        <p className={styles.predial}>
          {t('propertyTax')}: {priceFormatter(locale, Number(property.predial.replace(/\./g, '')))}
        </p>
      )}
    </aside>
  );
}
