import { notFound } from 'next/navigation';
import { metadatosPaginaFija } from '@/server/metadatos-pagina-fija';
import { setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';
import { buildWhatsAppUrl, getWhatsAppNumber } from '@/lib/whatsapp';
import { mensajeWhatsAppServicios } from '@/lib/whatsapp-mensajes';
import { REDES_SOCIALES } from '@/lib/redes-sociales';
import { IconoPie } from '@/components/IconosPie';
import { isLocale } from '@/i18n/config';

import styles from './page.module.css';
import { WhatsappLogoIcon } from '@phosphor-icons/react/ssr';

type ContactoPageProps = {
  params: Promise<{ locale: string }>;
};

export function generateMetadata({ params }: ContactoPageProps) {
  return metadatosPaginaFija(params, 'contact');
}

export default async function ContactoPage({ params }: ContactoPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  setRequestLocale(locale);
  const t = await getTranslations();

  const whatsappNumber = getWhatsAppNumber();
  const whatsappMessage = mensajeWhatsAppServicios(locale);
  const ctaUrl = whatsappNumber
    ? buildWhatsAppUrl({ number: whatsappNumber, message: whatsappMessage })
    : null;

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <div className={styles.header}>
          <h1 className={styles.title}>{t('contact.title')}</h1>
          <p className={styles.subtitle}>{t('contact.subtitle')}</p>
        </div>

        <div className={styles.contactCard}>
          {ctaUrl && (
            <section className={styles.contactInfo}>
              <h2 className={styles.contactLabel}>{t('contact.whatsapp')}</h2>
              <a
                href={ctaUrl}
                className={styles.whatsappBtn}
                target="_blank"
                rel="noopener noreferrer"
              >
                <WhatsappLogoIcon className={styles.whatsappIcon} size="1em" aria-hidden="true" />
                {t('contact.whatsappCta')}
              </a>
            </section>
          )}
          <section className={styles.contactInfo}>
            <h2 className={styles.contactLabel}>{t('contact.email')}</h2>
            <a href={`mailto:${t('footer.email')}`} className={styles.correo}>
              <IconoPie nombre="correo" />
              {t('footer.email')}
            </a>
          </section>
          <section className={styles.contactInfo}>
            <h2 className={styles.contactLabel}>{t('contact.social')}</h2>
            <ul className={styles.redes}>
              {REDES_SOCIALES.map((red) => (
                <li key={red.nombre}>
                  <a
                    href={red.url}
                    className={styles.red}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={red.nombre}
                    title={red.nombre}
                  >
                    <IconoPie nombre={red.icono} />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className={styles.localeSwitcher}>
          <a
            href={locale === 'es' ? '/en/contact' : '/es/contacto'}
            hrefLang={locale === 'es' ? 'en' : 'es-CO'}
            lang={locale === 'es' ? 'en' : 'es'}
            className={styles.localeLink}
          >
            {locale === 'es' ? 'View in English' : 'Ver en español'}
          </a>
        </div>
      </div>
    </main>
  );
}
