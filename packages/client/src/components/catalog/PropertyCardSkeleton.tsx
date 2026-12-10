import { getWhatsAppNumber } from '@/lib/whatsapp';
import cardStyles from './PropertyCard.module.css';
import utilStyles from './property-card-utils.module.css';
import specStyles from './SpecList.module.css';
import styles from './PropertyGrid.module.css';
import { Hueso } from './Hueso';

/** Anchos de las cuatro especificaciones (área, dormitorios, baños, estrato). */
const ANCHOS_SPECS = [64, 40, 40, 40] as const;

/**
 * Tarjeta de carga (AC2.2.8): `Hueso` sobre las mismas clases de `PropertyCard`.
 * Cada bloque toma su alto de la tipografía real (el texto invisible del bloque), así la imagen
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
        <Hueso height="100%" cuadrado data-testid="skeleton-imagen" />
      </div>
      <div className={cardStyles.content}>
        <div className={cardStyles.headerRow}>
          <Hueso width="30%" className={cardStyles.operationTag}>
            &nbsp;
          </Hueso>
          <Hueso width="20%" className={cardStyles.code}>
            &nbsp;
          </Hueso>
        </div>
        <div className={`${cardStyles.title} ${styles.lineasSkeleton}`}>
          <Hueso height="0.9em" width="90%" />
          <Hueso height="0.9em" width="60%" />
        </div>
        <Hueso width="50%" className={utilStyles.location}>
          &nbsp;
        </Hueso>
        <div className={specStyles.list} data-size="sm">
          {ANCHOS_SPECS.map((ancho, i) => (
            <Hueso key={i} width={ancho} className={specStyles.item}>
              <span className={specStyles.value}>
                <span className={`${specStyles.icon} ${styles.iconoSkeleton}`} />
                &nbsp;
              </span>
            </Hueso>
          ))}
        </div>
        <Hueso width="45%" className={cardStyles.price}>
          &nbsp;
        </Hueso>
        <div className={cardStyles.actions}>
          <Hueso>
            <span className={cardStyles.detailsLink}>&nbsp;</span>
          </Hueso>
          {conWhatsApp && (
            <Hueso>
              <span className={cardStyles.whatsappLink}>
                <span className={`${cardStyles.whatsappIcon} ${styles.iconoSkeleton}`} />
                &nbsp;
              </span>
            </Hueso>
          )}
        </div>
      </div>
    </article>
  );
}
