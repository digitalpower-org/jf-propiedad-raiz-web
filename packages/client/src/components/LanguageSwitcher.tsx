'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { getEquivalentPath, routes } from '@/i18n/routes';
import type { Locale } from '@/i18n/config';
import { GlobeIcon } from '@phosphor-icons/react/ssr';
import styles from './LanguageSwitcher.module.css';

interface LanguageSwitcherProps {
  readonly locale: Locale;
  readonly className?: string | undefined;
  readonly 'aria-label'?: string | undefined;
}

function LanguageSwitcherFallback({ targetLocale }: { targetLocale: Locale }) {
  return (
    <span className={styles.iconoCargando} aria-hidden="true">
      <GlobeIcon size="1em" />
    </span>
  );
}

function LanguageSwitcherInner({
  locale,
  className,
  'aria-label': ariaLabel,
}: LanguageSwitcherProps) {
  const t = useTranslations('localeSwitcher');
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams?.toString() ? `?${searchParams.toString()}` : '';
  const targetLocale = locale === 'es' ? 'en' : 'es';

  return (
    <Link
      href={getEquivalentPath(pathname, search, targetLocale)}
      className={className ?? ''}
      aria-label={ariaLabel ?? t('switchTo')}
      // El texto está en el idioma de destino («View in English» en la versión en español).
      lang={targetLocale}
      hrefLang={targetLocale === 'es' ? 'es-CO' : 'en'}
    >
      <span className={styles.icono} aria-hidden="true">
        <GlobeIcon size="1em" />
      </span>
      <span>{t('switchTo')}</span>
    </Link>
  );
}

export function LanguageSwitcher({
  locale,
  className,
  'aria-label': ariaLabel,
}: LanguageSwitcherProps) {
  const targetLocale = locale === 'es' ? 'en' : 'es';

  return (
    <Suspense fallback={<LanguageSwitcherFallback targetLocale={targetLocale} />}>
      <LanguageSwitcherInner locale={locale} className={className} aria-label={ariaLabel} />
    </Suspense>
  );
}
