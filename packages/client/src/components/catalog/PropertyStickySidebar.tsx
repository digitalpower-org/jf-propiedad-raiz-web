'use client';
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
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
        <a href={`/${locale}/propiedad/${property.slug}`} className={styles.primaryBtn}>
          {t('details')}
        </a>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            className={styles.whatsappBtn}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('contactAgent')}
          >
            <svg className={styles.whatsappIcon} viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.472.099-.174.05-.372-.025-.521-.075-.148-.663-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.372-.01-.57-.01-.198 0-.472.074-.695.273-.198.198-.573.669-.705.967-.075.15-.18.273-.446.372-.266.099-.622.174-.992.149-.372-.025-.521-.174-.645-.372-.125-.198-.399-.573-.597-.871-.198-.297-.075-.472.15-.67.323-.198.748-.372 1.122-.372.298 0 .597.223.77.472.198.248.323.497.472.82.149.323.125.67-.05.942-.174.273-.372.273-.57.348-.198.075-.399.15-.598.249-.198.099-.347.248-.522.422-.173.174-.52.643-.72.942-.199.297-.298.472-.273.57.024.075.446.792.916 2.158.491 1.437.747 2.39.772 2.515.024.1.099.174.198.249.1.074.274.173.398.198.149.024.198.025.298-.05.148-.075.547-.644 1.51-1.577 1.914-.373.372-.644.547-.867.572-.224.024-.498.05-.72.075-.223.025-.597-.174-.77-.472-.173-.297-.323-.573-.597-.87-.298-.297-.521-.573-.67-.846-.149-.273-.248-.573-.248-.846 0-.297.05-.472.198-.646.148-.149.398-.273.846-.572.448-.298.847-.547 1.245-.846.398-.298.621-.472.77-.547.148-.075.273-.173.447-.348.174-.173.273-.373.248-.548-.025-.198-.149-.597-.273-.821-.124-.223-.274-.498-.398-.797-.124-.297-.224-.447-.422-.621-.198-.174-.522-.472-.72-.696-.199-.224-.573-.644-.72-.967-.099-.297-.075-.546.074-.77.149-.223.423-.422.797-.596.372-.174.695-.249 1.07-.249.373 0 .67.1 1.019.273.348.198.621.498.82.797.199.298.273.696.198 1.095-.074.373-.248.797-.497 1.07-.249.273-.573.422-.943.547-.348.125-.72.249-1.143.249-.547 0-1.018-.174-1.292-.398-.273-.223-.422-.621-.521-.87-.099-.248-.174-.473-.198-.622-.025-.148-.05-.347.025-.52.173-.173.52-.422.87-.746.348-.323.572-.598.72-.796.149-.198.273-.398.249-.547-.025-.149-.174-.473-.398-.72-.224-.249-.498-.473-.797-.598-.298-.125-.695-.174-1.144-.174-.297 0-.62.025-.893.174-.273.149-.621.348-.893.597-.272.249-.447.547-.521.796-.075.249-.074.473-.05.647.024.173.273.422.62.645.348.223.62.372.869.348.199-.024.398-.224.573-.448.174-.223.273-.521.174-.771-.099-.248-.273-.472-.573-.621-.298-.149-.748-.224-1.244-.249-.498 0-.92.224-1.266.62-.347.398-.497 1.021-.423 1.442.074.422.323.896.77 1.195.447.297.87.372 1.218.249.348-.125.62-.372.77-.62.149-.248.199-.521.149-.745-.05-.224-.224-.572-.498-.77-.273-.198-.72-.198-1.095-.05-.373.15-.796.522-1.068.796-.273.273-.422.72-.372 1.043.05.324.373.695.894.87.521.174.894.075 1.168-.05.273-.125.472-.324.547-.597.074-.174.074-.448-.025-.597-.099-.149-.448-.398-.944-.67-.497-.273-.943-.423-1.317-.423-.373 0-.695.15-.943.448-.248.298-.372.72-.372 1.095 0 .373.125.771.398 1.069.273.297.72.472 1.219.398.497-.074.917-.398 1.168-.796.25-.398.324-.945.249-1.292-.075-.348-.199-.67-.373-.919-.174-.249-.422-.473-.797-.597-.373-.124-.821-.149-1.292-.075-.472.075-.845.398-1.094.77-.249.373-.422.846-.372 1.267.05.422.398.87.894.995.497.125.917.05 1.291-.199.373-.248.62-.597.72-.894.1-.297.075-.67-.025-.845-.1-.173-.373-.324-.747-.372-.372-.05-.796-.025-1.144.1-.348.124-.62.324-.845.598-.224.224-.373.522-.423.796-.05.274-.074.547-.025.82.05.273.273.522.695.67.422.149.845.075 1.144-.1.298-.248.62-.597.77-.893.15-.15.198-.348.249-.498.05-.149.1-.324.199-.52.099-.198.124-.447.075-.646-.05-.199-.199-.473-.423-.645-.224-.173-.573-.298-.944-.248-.373 0-.695.15-.943.448-.248.298-.372.72-.372 1.095 0 .373.125.771.398 1.069.273.297.72.472 1.219.398.497-.074.917-.398 1.168-.796.25-.398.324-.945.249-1.292-.075-.348-.199-.67-.373-.919-.174-.249-.422-.473-.797-.597-.373-.124-.821-.149-1.292-.075-.472.075-.845.398-1.094.77-.249.373-.422.846-.372 1.267.05.422.398.87.894.995.497.125.917.05 1.291-.199.373-.248.62-.597.72-.894.1-.297.075-.67-.025-.845-.1-.173-.373-.324-.747-.372-.372-.05-.796-.025-1.144.1-.348.124-.62.324-.845.598-.224.224-.373.522-.423.796-.05.274-.074.547-.025.82.05.273.273.522.695.67.422.149.845.075 1.144-.1" />
            </svg>
            <span>{t('contactAgent')}</span>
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
