'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { getRoute, type RouteKey } from '@/i18n/routes';
import { useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/config';
import { BrandLogo } from '@/components/BrandLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { getWhatsAppNumber, BRAND_NAME, buildWhatsAppUrl } from '@/lib/whatsapp';
import { mensajeWhatsAppGeneral } from '@/lib/whatsapp-mensajes';
import { MobileMenu } from '@/components/MobileMenu';
import { esEnlaceActivo } from '@/lib/enlace-activo';

import styles from './Navbar.module.css';
import { WhatsappLogoIcon } from '@phosphor-icons/react/ssr';

type NavbarLink = {
  readonly key: RouteKey;
  readonly label: { readonly es: string; readonly en: string };
};

type NavbarProps = {
  readonly locale: Locale;
};

export default function Navbar({ locale }: NavbarProps) {
  const t = useTranslations('navbar');
  const whatsappNumber = getWhatsAppNumber();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  const handleWhatsAppClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!whatsappNumber) return;
    const url = buildWhatsAppUrl({
      number: whatsappNumber,
      message: mensajeWhatsAppGeneral(locale),
    });
    e.currentTarget.href = url;
  };

  const links: NavbarLink[] = [
    { key: 'home', label: { es: 'Inicio', en: 'Home' } },
    { key: 'sale', label: { es: 'Venta', en: 'For Sale' } },
    { key: 'rent', label: { es: 'Alquiler', en: 'For Rent' } },
    { key: 'projects', label: { es: 'Proyectos', en: 'Projects' } },
    { key: 'services', label: { es: 'Servicios', en: 'Services' } },
    { key: 'about', label: { es: 'Nosotros', en: 'About Us' } },
    { key: 'contact', label: { es: 'Contacto', en: 'Contact' } },
    { key: 'consign', label: { es: 'Consignar inmueble', en: 'List Your Property' } },
  ];

  return (
    <nav className={styles.navbar}>
      <MobileMenu
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        locale={locale}
      />
      <div className={styles.navbarContainer}>
        <div className={styles.navbarLeft}>
          <a href={getRoute('home', locale)} className={styles.navbarLogo}>
            <BrandLogo className={styles.navbarLogoImagen} alt={BRAND_NAME} priority />
            <span className={styles.navbarLogoTexto} aria-hidden="true">
              {BRAND_NAME}
            </span>
          </a>
        </div>

        <div className={styles.navbarRight}>
          <div className={styles.navbarLinks}>
            {links.map((link) => {
              const href = getRoute(link.key, locale as 'es' | 'en');
              const activo = esEnlaceActivo(pathname, href);
              return (
                <a
                  key={link.key}
                  href={href}
                  aria-current={activo ? 'page' : undefined}
                  className={`${styles.navbarLink} ${activo ? styles.navbarLinkActive : ''}`}
                >
                  {link.label.es === link.label.en
                    ? link.label.es
                    : locale === 'es'
                      ? link.label.es
                      : link.label.en}
                </a>
              );
            })}
          </div>

          <LanguageSwitcher locale={locale} className={styles.languageSwitcher} />

          {whatsappNumber && (
            <a
              href={buildWhatsAppUrl({
                number: whatsappNumber,
                message: mensajeWhatsAppGeneral(locale),
              })}
              className={styles.whatsappButton}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('whatsapp')}
              onClick={handleWhatsAppClick}
            >
              <WhatsappLogoIcon className={styles.whatsappIcon} size="1em" aria-hidden="true" />
              {t('whatsapp')}
            </a>
          )}

          <button
            className={styles.mobileMenuButton}
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label={t('menuOpen')}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-menu"
            type="button"
          >
            <span className={styles.mobileMenuIcon} aria-hidden="true">
              ☰
            </span>
          </button>
        </div>
      </div>
    </nav>
  );
}
