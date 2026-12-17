'use client';
// AC7.3.10: con `images.unoptimized`, next/image no emite `srcset`; el <img> nativo lleva srcset, sizes,
// width/height, loading y decoding con los derivados WebP del backend (AC7.3.1).
/* eslint-disable @next/next/no-img-element */
import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import type { Foto, VideoYouTube, Panorama } from '@jf/shared-types';
import { FrameCornersIcon } from '@phosphor-icons/react/ssr';
import styles from './PropertyGallery.module.css';
import { derivadoHasta, srcsetMedia, urlMedia } from '@/lib/media-url';

/**
 * Ancho real de la foto principal según la rejilla de la ficha (1fr + barra lateral de 300 px
 * desde 768 y de 380 px desde 1024, página de 1280 como máximo). En móvil con DPR 3 el navegador
 * elige el derivado 1280 (AC7.3.3).
 */
/** Desplazamiento mínimo del dedo, en px, para que un deslizamiento cambie de foto. */
const UMBRAL_DESLIZAR = 40;

type Direccion = 'siguiente' | 'anterior';

const SIZES_PRINCIPAL =
  '(min-width: 1280px) 860px, (min-width: 1024px) calc(100vw - 440px), (min-width: 768px) calc(100vw - 360px), 100vw';

interface PropertyGalleryProps {
  readonly fotos: readonly Foto[];
  readonly videos?: readonly VideoYouTube[];
  readonly panoramas?: readonly Panorama[];
  readonly titulo: string;
  readonly locale: 'es' | 'en';
}

export function PropertyGallery({
  fotos,
  videos,
  panoramas,
  titulo,
  locale,
}: PropertyGalleryProps) {
  const t = useTranslations('property');
  const [mainIndex, setMainIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenIndex, setFullscreenIndex] = useState(0);
  // Hacia dónde entra la foto nueva: la animación la desliza desde ese lado. `null` en la primera
  // pintura, para que la foto inicial no se anime.
  const [direccion, setDireccion] = useState<Direccion | null>(null);
  const toqueInicio = useRef<number | null>(null);

  // Una entrada por FOTO: sus derivados (320/640/1280/2048) son tamaños del mismo encuadre y van
  // juntos en el `srcset`; nunca se navegan como fotos distintas.
  const allImages = fotos
    .filter((foto) => foto.derivados.length > 0)
    .map((foto, fotoIndex) => ({
      srcSet: srcsetMedia(foto.derivados),
      principal: derivadoHasta(foto.derivados, 1280)!,
      completa: derivadoHasta(foto.derivados, 2048)!,
      miniatura: derivadoHasta(foto.derivados, 320)!,
      alt: `${titulo} - ${t('gallery')} ${fotoIndex + 1}`,
    }));

  const total = allImages.length;
  const siguiente = (i: number) => (i < total - 1 ? i + 1 : 0);
  const anterior = (i: number) => (i > 0 ? i - 1 : total - 1);

  const elegirFoto = (indice: number) => {
    if (indice === mainIndex) return;
    setDireccion(indice > mainIndex ? 'siguiente' : 'anterior');
    setMainIndex(indice);
  };

  const pasarPrincipal = (dir: Direccion) => {
    setDireccion(dir);
    setMainIndex((i) => (dir === 'siguiente' ? siguiente(i) : anterior(i)));
  };

  const pasarCompleta = useCallback(
    (dir: Direccion) => {
      setDireccion(dir);
      setFullscreenIndex((i) =>
        dir === 'siguiente' ? (i < total - 1 ? i + 1 : 0) : i > 0 ? i - 1 : total - 1,
      );
    },
    [total],
  );

  // Deslizar con el dedo sobre la foto cambia a la siguiente o a la anterior (celular y tableta).
  const alTocar = (e: React.TouchEvent) => {
    toqueInicio.current = e.touches[0]?.clientX ?? null;
  };
  const alSoltar = (pasar: (dir: Direccion) => void) => (e: React.TouchEvent) => {
    const inicio = toqueInicio.current;
    toqueInicio.current = null;
    const fin = e.changedTouches[0]?.clientX;
    if (inicio === null || fin === undefined || total < 2) return;
    const dx = fin - inicio;
    if (Math.abs(dx) < UMBRAL_DESLIZAR) return;
    pasar(dx < 0 ? 'siguiente' : 'anterior');
  };

  const claseEntrada =
    direccion === 'siguiente'
      ? styles.entraDerecha
      : direccion === 'anterior'
        ? styles.entraIzquierda
        : '';

  const openFullscreen = () => {
    setFullscreenIndex(mainIndex);
    setIsFullscreen(true);
  };

  const closeFullscreen = useCallback(() => {
    setMainIndex(fullscreenIndex);
    setIsFullscreen(false);
  }, [fullscreenIndex]);

  // Keyboard navigation in fullscreen
  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') pasarCompleta('anterior');
      if (e.key === 'ArrowRight') pasarCompleta('siguiente');
      if (e.key === 'Escape') closeFullscreen();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, pasarCompleta, closeFullscreen]);

  // Sync mainIndex with fullscreenIndex - only run when both are truthy
  useEffect(() => {
    if (isFullscreen && fullscreenIndex !== mainIndex) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Syncing mainIndex with fullscreenIndex is intentional
      setMainIndex(() => fullscreenIndex);
    }
  }, [fullscreenIndex, isFullscreen, mainIndex]);

  const hasImages = allImages.length > 0;
  const currentImage = hasImages ? allImages[mainIndex] : null;

  // Render placeholder when no images
  if (!hasImages) {
    return (
      <div className={styles.gallery} role="region" aria-label={t('gallery')}>
        <div className={styles.placeholder} aria-hidden="true">
          <svg
            className={styles.placeholderIcon}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 002-2H6a2 2 0 002-2v12a2 2 0 002 2z" />
          </svg>
          <p className={styles.placeholderText}>
            {locale === 'es' ? 'Sin imágenes disponibles' : 'No images available'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.gallery} role="region" aria-label={t('gallery')}>
      {/* Main Image */}
      <div className={styles.mainImage}>
        {isFullscreen ? (
          // En `body`: ningún ancestro con `transform` (p. ej. el marco de la vista previa del
          // editor) puede encerrar la pantalla completa.
          createPortal(
            <div
              className={styles.fullscreenOverlay}
              onClick={closeFullscreen}
              role="dialog"
              aria-modal="true"
              aria-label={t('gallery')}
              onTouchStart={alTocar}
              onTouchEnd={alSoltar(pasarCompleta)}
            >
              <button
                className={styles.fullscreenClose}
                onClick={closeFullscreen}
                aria-label={locale === 'es' ? 'Cerrar vista completa' : 'Close fullscreen'}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
              <button
                className={styles.fullscreenNav}
                onClick={(e) => {
                  e.stopPropagation();
                  pasarCompleta('anterior');
                }}
                aria-label={locale === 'es' ? 'Anterior' : 'Previous'}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <img
                key={fullscreenIndex}
                src={urlMedia(allImages[fullscreenIndex]!.completa.clave)}
                srcSet={allImages[fullscreenIndex]!.srcSet}
                sizes="90vw"
                width={allImages[fullscreenIndex]!.completa.ancho}
                height={allImages[fullscreenIndex]!.completa.alto}
                alt={allImages[fullscreenIndex]!.alt}
                className={`${styles.fullscreenImage} ${claseEntrada}`}
                loading="eager"
                decoding="async"
              />
              <button
                className={`${styles.fullscreenNav} ${styles.fullscreenNavNext}`}
                onClick={(e) => {
                  e.stopPropagation();
                  pasarCompleta('siguiente');
                }}
                aria-label={locale === 'es' ? 'Siguiente' : 'Next'}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
              <div className={styles.fullscreenCounter}>
                {fullscreenIndex + 1} / {allImages.length}
              </div>
            </div>,
            document.body,
          )
        ) : (
          <div
            className={styles.marco}
            onTouchStart={alTocar}
            onTouchEnd={alSoltar(pasarPrincipal)}
          >
            {/* La `key` vuelve a montar la foto al cambiar, para que se anime su entrada. */}
            <img
              key={mainIndex}
              data-testid="galeria-principal"
              src={urlMedia(currentImage!.principal.clave)}
              srcSet={currentImage!.srcSet}
              sizes={SIZES_PRINCIPAL}
              width={currentImage!.principal.ancho}
              height={currentImage!.principal.alto}
              alt={currentImage!.alt}
              className={`${styles.mainImg} ${claseEntrada}`}
              loading={mainIndex === 0 ? 'eager' : 'lazy'}
              fetchPriority={mainIndex === 0 ? 'high' : 'auto'}
              decoding="async"
              onClick={openFullscreen}
            />
            {allImages.length > 1 && (
              <button
                className={styles.fullscreenBtn}
                onClick={openFullscreen}
                aria-label={t('fullscreen')}
              >
                <FrameCornersIcon size={24} weight="bold" aria-hidden />
              </button>
            )}
          </div>
        )}

        {/* Thumbnails */}
        {allImages.length > 1 && (
          <div className={styles.thumbnails} role="tablist" aria-label={t('gallery')}>
            {allImages.map((imagen, fotoIndex) => (
              <button
                key={fotoIndex}
                role="tab"
                aria-selected={mainIndex === fotoIndex}
                aria-label={`${t('gallery')} ${fotoIndex + 1}`}
                onClick={() => elegirFoto(fotoIndex)}
                className={`${styles.thumb} ${mainIndex === fotoIndex ? styles.thumbActive : ''}`}
              >
                <img
                  src={urlMedia(imagen.miniatura.clave)}
                  srcSet={imagen.srcSet}
                  sizes="80px"
                  alt={imagen.alt}
                  width={80}
                  height={60}
                  loading="lazy"
                  decoding="async"
                  className={styles.thumbImg}
                />
              </button>
            ))}
          </div>
        )}

        {/* Video indicators */}
        {videos && videos.length > 0 && (
          <div className={styles.mediaIndicators}>
            {videos.map((video, i) => (
              <button
                key={i}
                className={styles.mediaIndicator}
                aria-label={t('videoN', { n: i + 1 })}
              >
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </button>
            ))}
          </div>
        )}

        {/* Panorama indicators */}
        {panoramas && panoramas.length > 0 && (
          <div className={styles.mediaIndicators}>
            {panoramas.map((_, i) => (
              <button
                key={i}
                className={styles.mediaIndicator}
                aria-label={`${t('virtualTour')} ${i + 1}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7" />
                  <path d="M16 3h5v5" />
                  <path d="M8 21V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7" />
                  <path d="M3 10h18" />
                </svg>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
