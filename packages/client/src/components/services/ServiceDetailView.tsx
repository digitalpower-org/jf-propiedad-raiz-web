import { useTranslations } from 'next-intl';
import { WhatsappLogoIcon } from '@phosphor-icons/react/ssr';
import type { Translatable } from '@jf/shared-types';
import { PropertyGallery } from '@/components/catalog/PropertyGallery';
import type { Locale } from '@/i18n/config';
import { getRoute } from '@/i18n/routes';
import { buildWhatsAppUrl, getWhatsAppNumber } from '@/lib/whatsapp';
import { mensajeWhatsAppCotizarServicio } from '@/lib/whatsapp-mensajes';
import type { ServiceDetail } from '@/server/services';
import styles from './ServiceDetailView.module.css';

interface ServiceDetailViewProps {
  readonly servicio: ServiceDetail;
  readonly locale: Locale;
}

/**
 * Detalle de un servicio (AC5.1.2): título, resumen, cuerpo técnico, galería de proyectos
 * (si hay fotos) y cotización directa por WhatsApp con el título del servicio. Sin formulario,
 * calendario ni pagos (AC5.1.4).
 */
export function ServiceDetailView({ servicio, locale }: ServiceDetailViewProps) {
  const t = useTranslations('services');
  const tNav = useTranslations('nav');

  const elegir = (valor?: Translatable) => valor?.[locale]?.trim() || valor?.es?.trim() || '';
  const titulo = elegir(servicio.titulo);
  const resumen = elegir(servicio.resumen);
  const parrafos = elegir(servicio.cuerpo)
    .split(/\n{2,}/)
    .map((parrafo) => parrafo.trim())
    .filter(Boolean);
  const fotos = servicio.fotos ?? [];

  const numero = getWhatsAppNumber();
  const whatsappUrl =
    numero &&
    buildWhatsAppUrl({
      number: numero,
      message: mensajeWhatsAppCotizarServicio(servicio.titulo?.es?.trim() || titulo, locale),
    });

  return (
    <main className={styles.page}>
      <article className={styles.content}>
        <a href={getRoute('services', locale)} className={styles.backLink}>
          ← {tNav('services')}
        </a>

        <header className={styles.header}>
          <h1 className={styles.title}>{titulo}</h1>
          {resumen && <p className={styles.subtitle}>{resumen}</p>}
        </header>

        {fotos.length > 0 && (
          <div className={styles.galeria}>
            <PropertyGallery fotos={fotos} titulo={titulo} locale={locale} />
          </div>
        )}

        {parrafos.length > 0 && (
          <div className={styles.cuerpo}>
            {parrafos.map((parrafo, i) => (
              <p key={i} className={styles.parrafo}>
                {parrafo}
              </p>
            ))}
          </div>
        )}

        {whatsappUrl && (
          <a
            href={whatsappUrl}
            className={styles.whatsappBtn}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsappLogoIcon size={24} aria-hidden="true" />
            <span>{t('quoteWhatsapp')}</span>
          </a>
        )}
      </article>
    </main>
  );
}
