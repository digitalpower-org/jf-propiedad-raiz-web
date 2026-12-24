import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/config';
import { getRoute } from '@/i18n/routes';
import { pickTranslatable } from '@/lib/translatable';
import type { ServiceDetail } from '@/server/services';
import styles from './ServicesView.module.css';

export type ServicioTarjeta = Pick<ServiceDetail, 'slug' | 'titulo' | 'resumen'>;

interface ServicesViewProps {
  /** Servicios activos, ya ordenados por `orden` (AC5.1.1). */
  readonly servicios: readonly ServicioTarjeta[];
  readonly locale: Locale;
  /** El backend falló: se avisa con un estado propio y no se confunde con «sin servicios». */
  readonly noDisponible?: boolean;
}

/** Índice de servicios (US5.1): una tarjeta por servicio activo, con enlace a su detalle. */
export function ServicesView({ servicios, locale, noDisponible = false }: ServicesViewProps) {
  const t = useTranslations('services');
  const tNav = useTranslations('nav');

  const tarjetas = servicios
    .map((servicio) => ({
      slug: servicio.slug,
      titulo: pickTranslatable(servicio.titulo, locale),
      resumen: pickTranslatable(servicio.resumen, locale),
    }))
    .filter((tarjeta) => tarjeta.titulo);

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <div className={styles.header}>
          <h1 className={styles.title}>{tNav('services')}</h1>
        </div>

        {noDisponible && (
          <section data-testid="servicios-no-disponible" className={styles.emptyState}>
            <h2 className={styles.estadoTitulo}>{t('unavailableTitle')}</h2>
            <p className={styles.emptyText}>{t('unavailableHint')}</p>
          </section>
        )}

        {!noDisponible && tarjetas.length === 0 && (
          <section data-testid="servicios-vacio" className={styles.emptyState}>
            <h2 className={styles.estadoTitulo}>{t('emptyTitle')}</h2>
            <p className={styles.emptyText}>{t('emptyHint')}</p>
          </section>
        )}

        {!noDisponible && tarjetas.length > 0 && (
          <ul data-testid="servicios-lista" className={styles.lista}>
            {tarjetas.map((tarjeta) => (
              <li key={tarjeta.slug} className={styles.tarjeta}>
                <h2 className={styles.tarjetaTitulo}>
                  <Link
                    href={getRoute('serviceDetail', locale, { slug: tarjeta.slug })}
                    className={styles.enlace}
                    prefetch={false}
                  >
                    {tarjeta.titulo}
                  </Link>
                </h2>
                {tarjeta.resumen && (
                  <p data-testid="servicio-resumen" className={styles.tarjetaResumen}>
                    {tarjeta.resumen}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
