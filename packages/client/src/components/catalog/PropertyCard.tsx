import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { PropertyCard } from '@jf/shared-types';
import { isNewProperty } from '@/lib/property';
import { buildWhatsAppUrl, getWhatsAppNumber } from '@/lib/whatsapp';
import {
  formatPrice,
  getOperacionLabel,
  buildWhatsAppMessage,
  renderSpecs,
} from './property-card-utils';

import React, { ReactElement } from 'react';
import styles from './PropertyCard.module.css';
import { HouseLineIcon, WhatsappLogoIcon } from '@phosphor-icons/react/ssr';

interface PropertyCardProps {
  readonly property: PropertyCard;
  readonly locale: 'es' | 'en';
}

export function PropertyCardComponent({ property, locale }: PropertyCardProps) {
  const t = useTranslations('property');
  const isNew = isNewProperty(property.createdAt);

  const portada = property.portada?.[1]?.clave || property.portada?.[0]?.clave;
  const sizes = '(max-width: 375px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw';

  const price = formatPrice(property.precio, locale);
  const operacionLabel = getOperacionLabel(property.operacion, locale);
  const titulo = property.titulo[locale] ?? property.titulo.es ?? '';
  const codigo = property.codigo ?? '';

  // WhatsApp URL for the card (US2.5, AC2.5.1, AC2.5.2)
  const numero = getWhatsAppNumber();
  const whatsappUrl =
    numero &&
    buildWhatsAppUrl({
      number: numero,
      message: buildWhatsAppMessage(t, property, locale),
    });

  return (
    <article className={styles.card}>
      {isNew && <div className={styles.newBadge}>{t('newBadge')}</div>}

      <div className={styles.imageContainer}>
        {portada ? (
          <Image
            src={`/${portada}`}
            alt={titulo}
            fill
            sizes={sizes}
            className={styles.image}
            loading="lazy"
            placeholder="blur"
            blurDataURL="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
          />
        ) : (
          <div className={styles.imagePlaceholder}>
            <HouseLineIcon className={styles.placeholderIcon} size="1em" aria-hidden="true" />
          </div>
        )}

        {property.destacada && (
          <div className={styles.featuredBadge}>{locale === 'es' ? 'Destacada' : 'Featured'}</div>
        )}
      </div>

      <div className={styles.content}>
        <div className={styles.headerRow}>
          <span className={styles.operationTag}>{operacionLabel}</span>
          <span className={styles.code}>{codigo}</span>
        </div>

        <h3 className={styles.title} style={{ WebkitLineClamp: 1 }}>
          {titulo}
        </h3>

        {renderSpecs(property, t)}

        <p className={styles.price}>{price}</p>

        <div className={styles.actions}>
          <Link
            href={`/${locale}/propiedad/${property.slug}`}
            className={styles.detailsLink}
            prefetch={false}
          >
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
