'use client';
import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { VideoYouTube } from '@jf/shared-types';
import { extractYouTubeId } from '@/lib/youtube';
import media from './MediaSeccion.module.css';
import styles from './VideoFacade.module.css';

interface VideoFacadeProps {
  readonly videos: readonly VideoYouTube[];
  readonly locale: 'es' | 'en';
  /** Título de cada video en YouTube (mismo orden); `null` o ausente → «Video N». */
  readonly titulos?: readonly (string | null)[] | undefined;
}

export function VideoFacade({ videos, locale, titulos }: VideoFacadeProps) {
  const t = useTranslations('property');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const tituloId = useId();

  if (!videos || videos.length === 0) return null;

  const tituloDe = (index: number) => titulos?.[index] ?? t('videoN', { n: index + 1 });

  return (
    <section className={media.section} aria-labelledby={tituloId}>
      <h2 id={tituloId} className={media.title}>
        <span className={media.icono} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
        {t('videos')}
      </h2>
      <div className={media.grid} role="list">
        {videos.map((videoUrl, index) => {
          const videoId = extractYouTubeId(videoUrl);
          // hqdefault (480×360) existe en todos los videos; maxresdefault solo en los subidos en HD
          // y, si falta, YouTube devuelve un cuadro gris.
          const thumbnailUrl = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '';
          const titulo = tituloDe(index);

          return (
            <div key={index} className={media.card} role="listitem">
              {videoId && (
                <div className={styles.thumbnailWrapper}>
                  <img
                    src={thumbnailUrl}
                    alt={titulo}
                    className={styles.thumbnail}
                    loading="lazy"
                    width="480"
                    height="360"
                  />
                  <button
                    className={styles.playBtn}
                    onClick={() => setOpenIndex(index)}
                    aria-label={`${titulo}`}
                  >
                    <span className={styles.playCirculo} aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="currentColor">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  </button>
                </div>
              )}

              <h3 className={styles.videoTitle}>{titulo}</h3>
            </div>
          );
        })}
      </div>

      {/* Modal */}
      {openIndex !== null && videos[openIndex] && (
        <div
          className={styles.modalOverlay}
          onClick={() => setOpenIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label={t('videos')}
        >
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <button
              className={styles.modalClose}
              onClick={() => setOpenIndex(null)}
              aria-label={locale === 'es' ? 'Cerrar video' : 'Close video'}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
            <div className={styles.modalContent}>
              {(() => {
                const videoId = extractYouTubeId(videos[openIndex]);
                if (!videoId) return null;
                return (
                  <iframe
                    title={tituloDe(openIndex)}
                    src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className={styles.iframe}
                  />
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
