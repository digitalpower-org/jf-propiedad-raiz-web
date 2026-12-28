import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n/config';
import { pickTranslatable } from '@/lib/translatable';
import {
  bloquesDeTexto,
  fechaTextoLegal,
  infoLegal,
  type ContenidoLegal,
  type DocumentoLegal,
} from '@/lib/textos-legales';

import styles from './PaginaLegal.module.css';

function Texto({ texto }: { readonly texto: string }) {
  return bloquesDeTexto(texto).map((bloque, i) =>
    bloque.tipo === 'lista' ? (
      <ul key={i} className={styles.list}>
        {bloque.items.map((item, j) => (
          <li key={j}>{item}</li>
        ))}
      </ul>
    ) : (
      <p key={i} className={styles.sectionBody}>
        {bloque.texto}
      </p>
    ),
  );
}

interface PaginaLegalProps {
  readonly documento: DocumentoLegal;
  readonly contenido: ContenidoLegal;
  readonly locale: Locale;
}

/** Página legal (US5.3): mismo diseño para los tres documentos, con el texto del panel (US4.6). */
export async function PaginaLegal({ documento, contenido, locale }: PaginaLegalProps) {
  const { base } = infoLegal(documento)!;
  const t = await getTranslations(base);
  const tLegal = await getTranslations('legal');

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        {locale === 'es' && contenido.borrador && (
          <div className={styles.draftBanner} role="status" aria-live="polite">
            {tLegal('draftNotice')}
          </div>
        )}
        {locale === 'en' && (
          <div className={styles.courtesyBanner} role="status" aria-live="polite">
            {tLegal('courtesyTranslation')}
          </div>
        )}
        <div className={styles.header}>
          <h1 className={styles.title}>{t('title')}</h1>
          <p className={styles.lastUpdated}>
            {t('lastUpdated', { date: fechaTextoLegal(base, locale, contenido.updatedAt) })}
          </p>
          <div className={styles.intro}>
            <Texto texto={pickTranslatable(contenido.introduccion, locale)} />
          </div>
        </div>

        {contenido.secciones.map((seccion) => {
          const titulo = pickTranslatable(seccion.titulo, locale);
          return (
            <section key={seccion.id} className={styles.section}>
              {titulo && <h2 className={styles.sectionTitle}>{titulo}</h2>}
              <Texto texto={pickTranslatable(seccion.cuerpo, locale)} />
            </section>
          );
        })}
      </div>
    </main>
  );
}
