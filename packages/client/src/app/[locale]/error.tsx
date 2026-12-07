'use client';

import { useLocale, useTranslations } from 'next-intl';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { digestDe } from '@/components/errors/digest';

/**
 * AC5.4.8: límite de error de las páginas. «Reintentar» usa `retry()` de Next 16, que vuelve a
 * pedir los datos del segmento y a renderizarlo.
 */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('errors.page');
  const locale = useLocale();
  const digest = digestDe(error);

  return (
    <ErrorScreen
      title={t('title')}
      body={t('body')}
      retryLabel={t('retry')}
      homeLabel={t('home')}
      homeHref={`/${locale}`}
      reference={digest ? t('reference', { code: digest }) : undefined}
      onRetry={retry}
    />
  );
}
