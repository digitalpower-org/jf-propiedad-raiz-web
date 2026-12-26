import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/config';
import { getRoute } from '@/i18n/routes';
import { BrandLogo } from '@/components/BrandLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { getWhatsAppNumber, BRAND_NAME, buildWhatsAppUrl } from '@/lib/whatsapp';
import { mensajeWhatsAppGeneral } from '@/lib/whatsapp-mensajes';

import { REDES_SOCIALES } from '@/lib/redes-sociales';
import { IconoPie } from '@/components/IconosPie';

import styles from './Footer.module.css';

import { WhatsappLogoIcon } from '@phosphor-icons/react/ssr';

/** Sitio de quien desarrolla la web (crédito del pie). */
const WEB_DESARROLLO = 'https://desarrollosdigitalpower.com';

const NAV_LINKS: { readonly key: string; readonly labelKey: string }[] = [
  { key: 'sale', labelKey: 'nav.sale' },
  { key: 'rent', labelKey: 'nav.rent' },
  { key: 'projects', labelKey: 'nav.projects' },
  { key: 'services', labelKey: 'nav.services' },
  { key: 'about', labelKey: 'nav.about' },
  { key: 'contact', labelKey: 'nav.contact' },
  { key: 'consign', labelKey: 'nav.consign' },
];

/** «573024679380» → «+57 302 467 9380». Otros formatos se muestran con «+» y sin espacios. */
function telefonoLegible(numero: string): string {
  const m = /^57(\d{3})(\d{3})(\d{4})$/.exec(numero);
  return m ? `+57 ${m[1]} ${m[2]} ${m[3]}` : `+${numero}`;
}

const LEGAL_LINKS: { readonly key: string; readonly labelKey: string }[] = [
  { key: 'privacy', labelKey: 'footer.legal.privacy' },
  { key: 'dataPolicy', labelKey: 'footer.legal.dataPolicy' },
  { key: 'terms', labelKey: 'footer.legal.terms' },
];

// Componente de servidor: el pie (iconos incluidos) no suma JS en ninguna página. El único
// trozo interactivo, LanguageSwitcher, es su propio componente de cliente.
export default function Footer({ locale }: { readonly locale: Locale }) {
  const t = useTranslations();
  const whatsappNumber = getWhatsAppNumber();

  // `data-pie-sitio`: WhatsAppFlotante se aparta cuando el pie está a la vista.
  return (
    <footer className={styles.footer} data-pie-sitio>
      <div className={styles.container}>
        <div className={styles.footerGrid}>
          <div className={styles.logoSection}>
            <BrandLogo className={styles.logoImagen} />
            <div className={styles.logoText}>{BRAND_NAME}</div>
            <p className={styles.logoSubtitle}>{t('footer.companySubtitle')}</p>
            <p className={`${styles.contactItem} ${styles.ubicacion}`}>
              <IconoPie nombre="ubicacion" />
              {t('footer.location')}
            </p>
          </div>

          <div className={styles.navSection}>
            <h2 className={styles.sectionTitle}>{t('footer.navigation')}</h2>
            <ul className={styles.linkList}>
              {NAV_LINKS.map((link) => (
                <li key={link.key}>
                  <Link href={getRoute(link.key as never, locale)} className={styles.link}>
                    {t(link.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* WhatsApp es un medio de contacto más: va en la misma columna, con su CTA dorado. */}
          <div className={styles.contactSection}>
            <h2 className={styles.sectionTitle}>{t('footer.contact')}</h2>
            <ul className={styles.contactList}>
              {whatsappNumber && (
                <li>
                  <a href={`tel:+${whatsappNumber}`} className={styles.contactItem}>
                    <IconoPie nombre="telefono" />
                    {telefonoLegible(whatsappNumber)}
                  </a>
                </li>
              )}
              <li>
                <a href={`mailto:${t('footer.email')}`} className={styles.contactItem}>
                  <IconoPie nombre="correo" />
                  {t('footer.email')}
                </a>
              </li>
            </ul>
            {/* Las redes se reparten en el mismo ancho que el CTA dorado. */}
            <div className={styles.acciones}>
              {whatsappNumber && (
                <a
                  href={buildWhatsAppUrl({
                    number: whatsappNumber,
                    message: mensajeWhatsAppGeneral(locale),
                  })}
                  className={styles.whatsappCta}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsappLogoIcon size={20} weight="fill" aria-hidden="true" />
                  {t('footer.whatsappCta')}
                </a>
              )}
              <ul className={styles.redes} aria-label={t('footer.social')}>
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
            </div>
          </div>

          <div className={styles.languageSection}>
            <h2 className={styles.sectionTitle}>{t('footer.language')}</h2>
            <LanguageSwitcher locale={locale} className={styles.languageLink} />
          </div>
        </div>

        <div className={styles.bottomBar}>
          <p className={styles.copyright}>
            {t('footer.copyright', { year: new Date().getFullYear() })}
          </p>
          <a href={WEB_DESARROLLO} target="_blank" rel="noopener" className={styles.credit}>
            {t('footer.credit')}
          </a>
          <div className={styles.legalLinks}>
            {LEGAL_LINKS.map((link) => (
              <Link
                key={link.key}
                href={getRoute(link.key as never, locale)}
                className={styles.legalLink}
              >
                {t(link.labelKey)}
              </Link>
            ))}
            {/* AC1.5.9: con la sesión activa entra directo; sin ella, el panel pide ingresar. Carga
                completa (`<a>`) para no mezclar los estilos del panel con los del sitio. */}
            <a href={`/${locale}/admin`} rel="nofollow" className={styles.legalLink}>
              {t('nav.login')}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
