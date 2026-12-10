// Sin 'use client': solo pinta. En la ficha pública se renderiza en el servidor y sus íconos de
// Phosphor llegan como SVG en el HTML, sin JS en el navegador (LCP de la ficha, AC7.2.1).
import { useTranslations } from 'next-intl';
import type { PuntoInteres } from '@jf/shared-types';
import { categoriaPuntoInteres } from '@/lib/puntos-interes';
import { IconoPuntoInteres } from './IconoPuntoInteres';
import styles from './PropertyPOIs.module.css';

interface PropertyPOIsProps {
  readonly puntosInteres?: readonly PuntoInteres[];
  readonly locale: 'es' | 'en';
}

/** Puntos de interés de la ficha (AC2.4.4): icono por categoría y etiqueta en el idioma. */
export function PropertyPOIs({ puntosInteres, locale }: PropertyPOIsProps) {
  const t = useTranslations('property');

  if (!puntosInteres || puntosInteres.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby={styles.titleId}>
      <h2 id={styles.titleId} className={styles.title}>
        {t('pointsOfInterest')}
      </h2>
      <ul className={styles.list} role="list">
        {puntosInteres.map((poi, index) => {
          const categoria = categoriaPuntoInteres(poi.categoria);
          // La etiqueta en el idioma, luego en español y, sin etiqueta, el nombre de la categoría.
          const label =
            poi.etiqueta?.[locale] || poi.etiqueta?.es || categoria?.[locale] || poi.categoria;

          return (
            <li key={index} className={styles.item}>
              <span className={styles.icon} aria-hidden="true">
                <IconoPuntoInteres categoria={poi.categoria} />
              </span>
              <span className={styles.label}>{label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
