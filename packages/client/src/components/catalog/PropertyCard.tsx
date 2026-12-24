// AC7.3.10: con `images.unoptimized`, next/image no emite `srcset`; la portada usa <img> nativo con
// srcset, sizes, width/height, loading y decoding sobre los derivados WebP del backend (AC7.3.1).
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { PropertyCard } from '@jf/shared-types';
import { pickTranslatable } from '@/lib/translatable';
import { isNewProperty } from '@/lib/property';
import { buildWhatsAppUrl, getWhatsAppNumber } from '@/lib/whatsapp';
import {
  formatPrice,
  etiquetaOperacion,
  buildWhatsAppMessage,
  renderSpecs,
} from './property-card-utils';

import React, { ReactElement } from 'react';
import styles from './PropertyCard.module.css';
import { HouseLineIcon, WhatsappLogoIcon } from '@phosphor-icons/react/ssr';
import { derivadoHasta, srcsetMedia, urlMedia } from '@/lib/media-url';

/**
 * Ancho de la tarjeta en la rejilla del catálogo: 1 columna, 2 desde 768, 3 desde 1024 y 4 desde
 * 1280 (página de 1280 como máximo, ~300 px por tarjeta).
 */
export const SIZES_TARJETA_CATALOGO =
  '(min-width: 1280px) 300px, (min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw';

/** Destacadas de la portada: 1 columna, 2 desde 768 y 4 desde 1024. */
export const SIZES_TARJETA_DESTACADAS =
  '(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 768px) 50vw, 100vw';

interface PropertyCardProps {
  readonly property: PropertyCard;
  readonly locale: 'es' | 'en';
  /** `sizes` de la portada según la rejilla donde se pinta la tarjeta. */
  readonly sizes?: string;
}

export function PropertyCardComponent({
  property,
  locale,
  sizes = SIZES_TARJETA_CATALOGO,
}: PropertyCardProps) {
  const t = useTranslations('property');
  const isNew = isNewProperty(property.createdAt);

  const derivadosPortada = property.portada ?? [];
  // Respaldo de 640 para navegadores sin `srcset`; el resto lo elige el navegador con `sizes`.
  const portada = derivadoHasta(derivadosPortada, 640);

  const price = formatPrice(property.precio, locale);
  const operacionLabel = etiquetaOperacion(property, locale);
  const titulo = pickTranslatable(property.titulo, locale);
  const codigo = property.codigo ?? '';

  // WhatsApp URL for the card (US2.5, AC2.5.1, AC2.5.2)
  const numero = getWhatsAppNumber();
  const whatsappUrl =
    numero &&
    buildWhatsAppUrl({
      number: numero,
      message: buildWhatsAppMessage(property, locale),
    });

  const hrefDetalle = `/${locale}/propiedad/${property.slug}`;

  return (
    <article className={styles.card}>
      {isNew && <div className={styles.newBadge}>{t('newBadge')}</div>}

      <div className={styles.imageContainer}>
        {/* La foto también abre la ficha. Fuera del orden de tabulación: el teclado ya llega con
            «Ver detalle» y así no hay dos paradas al mismo destino. */}
        <Link
          href={hrefDetalle}
          className={styles.imageLink}
          prefetch={false}
          tabIndex={-1}
          // Sin foto el enlace no tendría texto: lleva el título como nombre (WCAG 2.4.4).
          aria-label={titulo}
        >
          {portada ? (
            <img
              src={urlMedia(portada.clave)}
              srcSet={srcsetMedia(derivadosPortada)}
              sizes={sizes}
              width={portada.ancho}
              height={portada.alto}
              alt={titulo}
              className={styles.image}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className={styles.imagePlaceholder}>
              <HouseLineIcon className={styles.placeholderIcon} size="1em" aria-hidden="true" />
            </div>
          )}
        </Link>

        {property.destacada && (
          <div className={styles.featuredBadge}>{locale === 'es' ? 'Destacada' : 'Featured'}</div>
        )}
      </div>

      <div className={styles.content}>
        <div className={styles.headerRow}>
          <span className={styles.operationTag}>{operacionLabel}</span>
          <span className={styles.code}>{codigo}</span>
        </div>

        <h3 className={styles.title}>{titulo}</h3>

        {renderSpecs(property, t, locale)}

        <p className={styles.price}>{price}</p>

        <div className={styles.actions}>
          <Link href={hrefDetalle} className={styles.detailsLink} prefetch={false}>
            {t('details')}
          </Link>
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              className={styles.whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('contactAgent')}
            >
              <WhatsappLogoIcon className={styles.whatsappIcon} size="1em" aria-hidden="true" />
              {t('contactAgent')}
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
