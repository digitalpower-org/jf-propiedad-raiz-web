import { Skeleton } from '@mantine/core';
import { getWhatsAppNumber } from '@/lib/whatsapp';
import cardStyles from './PropertyCard.module.css';
import utilStyles from './property-card-utils.module.css';
import specStyles from './SpecList.module.css';
import styles from './PropertyGrid.module.css';

/** Anchos de las cuatro especificaciones (área, dormitorios, baños, estrato). */
const ANCHOS_SPECS = [64, 40, 40, 40] as const;

/**
 * Tarjeta de carga (AC2.2.8): `Skeleton` de Mantine sobre las mismas clases de `PropertyCard`.
 * Cada bloque toma su alto de la tipografía real (el texto invisible del Skeleton), así la imagen
 * conserva su 4:3 y la tarjeta mide lo mismo que la real: no hay saltos de layout al llegar.
 */
export function PropertyCardSkeleton() {
  // Mismo criterio que la tarjeta real: sin número configurado no hay botón de WhatsApp.
  const conWhatsApp = Boolean(getWhatsAppNumber());

  return (
    <article
      className={`${cardStyles.card} ${styles.cardSkeleton}`}
      aria-hidden="true"
      data-testid="skeleton-card"
    >
      <div className={cardStyles.imageContainer}>
        <Skeleton height="100%" radius={0} data-testid="skeleton-imagen" />
      </div>
      <div className={cardStyles.content}>
        <div className={cardStyles.headerRow}>
          <Skeleton width="30%" className={cardStyles.operationTag}>
            &nbsp;
          </Skeleton>
          <Skeleton width="20%" className={cardStyles.code}>
            &nbsp;
          </Skeleton>
        </div>
        <div className={`${cardStyles.title} ${styles.lineasSkeleton}`}>
          <Skeleton height="0.9em" width="90%" />
          <Skeleton height="0.9em" width="60%" />
        </div>
        <Skeleton width="50%" className={utilStyles.location}>
          &nbsp;
        </Skeleton>
        <div className={specStyles.list} data-size="sm">
          {ANCHOS_SPECS.map((ancho, i) => (
            <Skeleton key={i} width={ancho} className={specStyles.item}>
              <span className={specStyles.value}>
                <span className={`${specStyles.icon} ${styles.iconoSkeleton}`} />
                &nbsp;
              </span>
            </Skeleton>
          ))}
        </div>
        <Skeleton width="45%" className={cardStyles.price}>
          &nbsp;
        </Skeleton>
        <div className={cardStyles.actions}>
          <Skeleton>
            <span className={cardStyles.detailsLink}>&nbsp;</span>
          </Skeleton>
          {conWhatsApp && (
            <Skeleton>
              <span className={cardStyles.whatsappLink}>
                <span className={`${cardStyles.whatsappIcon} ${styles.iconoSkeleton}`} />
                &nbsp;
              </span>
            </Skeleton>
          )}
        </div>
      </div>
    </article>
  );
}
