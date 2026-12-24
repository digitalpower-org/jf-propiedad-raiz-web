import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { defaultLocale, isLocale } from '@/i18n/config';
import { getRoute } from '@/i18n/routes';

import { LogoSinMenu } from '@/components/errors/LogoSinMenu';
import styles from './not-found.tsx.module.css';

/**
 * 404 dentro del sitio: con menú y pie, en el idioma de la ruta. La lanzan `notFound()` de las
 * páginas (ficha o servicio inexistente) y `[...resto]` para rutas que no existen.
 */
export default async function NotFoundPage() {
  const pedido = await getLocale();
  const locale = isLocale(pedido) ? pedido : defaultLocale;
  const t = await getTranslations({ locale, namespace: 'notFound' });

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <LogoSinMenu />
        <p className={styles.code}>404</p>
        <h1 className={styles.title}>{t('title')}</h1>
        <p className={styles.subtitle}>{t('text')}</p>
        <div className={styles.links}>
          <Link href={getRoute('home', locale)} className={styles.primaryLink}>
            {t('home')}
          </Link>
          <Link href={getRoute('sale', locale)} className={styles.homeLink}>
            {t('sale')}
          </Link>
        </div>
      </div>
    </main>
  );
}
