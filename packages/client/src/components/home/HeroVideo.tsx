'use client';

import { useEffect, useRef, useState } from 'react';
import { conexionDelNavegador, esperarPrimeraCarga, senalMala } from '@/lib/primera-carga';
import styles from './HeroVideo.module.css';

/**
 * Video de fondo del hero. La imagen del hero (su primer fotograma) sigue siendo el LCP: el video
 * no se pide hasta que terminó la primera carga (`esperarPrimeraCarga`) y aparece con un fundido
 * cuando ya se está reproduciendo. Con «reducir movimiento» o ahorro de datos no se carga.
 *
 * Desde 641 px (tableta y escritorio) se carga `src`. En el celular se carga `srcMovil`, una versión
 * vertical y ligera, con Wi-Fi o con datos, salvo que la señal sea mala (`senalMala`). Si aun así el
 * video no arranca o se detiene más de `ESPERA_MAXIMA_MS`, se cancela y queda la imagen.
 */
export const CONSULTA_VIDEO_HERO = '(min-width: 641px)';

export const ESPERA_MAXIMA_MS = 6000;

/** Qué video toca según el ancho y la señal; `null` = ninguno (queda la imagen). */
export function elegirVideoHero(src: string, srcMovil?: string | null): string | null {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  if (conexionDelNavegador()?.saveData) return null;
  if (matchMedia(CONSULTA_VIDEO_HERO).matches) return src;
  return srcMovil && !senalMala() ? srcMovil : null;
}

export function HeroVideo({
  src,
  srcMovil,
  tipo = 'video/mp4',
}: {
  src: string;
  srcMovil?: string | null;
  tipo?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [cargar, setCargar] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(
    // La señal se mira al final: con la página ya cargada hay datos para juzgarla.
    () => esperarPrimeraCarga(() => setCargar(elegirVideoHero(src, srcMovil))),
    [src, srcMovil],
  );

  useEffect(() => {
    const video = ref.current;
    if (!cargar || !video) return;

    let limite: ReturnType<typeof setTimeout> | undefined;
    const detenerLimite = () => clearTimeout(limite);
    const iniciarLimite = () => {
      detenerLimite();
      if (cargar !== srcMovil) return;
      limite = setTimeout(() => {
        // Sin fuente, el navegador corta la descarga; quitar solo el elemento no la detiene.
        video.replaceChildren();
        video.load();
        setVisible(false);
        setCargar(null);
      }, ESPERA_MAXIMA_MS);
    };

    video.addEventListener('waiting', iniciarLimite);
    video.addEventListener('playing', detenerLimite);
    iniciarLimite();
    // Safari exige `muted` como propiedad (no solo atributo) para permitir el autoplay.
    video.muted = true;
    video.play().catch(() => {});

    return () => {
      detenerLimite();
      video.removeEventListener('waiting', iniciarLimite);
      video.removeEventListener('playing', detenerLimite);
    };
  }, [cargar, srcMovil]);

  if (!cargar) return null;

  return (
    <video
      ref={ref}
      className={styles.video}
      data-visible={visible}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setVisible(true)}
    >
      <source src={cargar} type={tipo} />
    </video>
  );
}
