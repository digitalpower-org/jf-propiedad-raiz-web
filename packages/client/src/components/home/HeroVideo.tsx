'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './HeroVideo.module.css';

/**
 * Video de fondo del hero. La imagen del hero (su primer fotograma) sigue siendo el LCP: el video
 * no se pide hasta que la página terminó de cargar y aparece con un fundido cuando ya se está
 * reproduciendo. Con «reducir movimiento» o ahorro de datos no se carga.
 *
 * Solo desde 641 px (tableta y escritorio). En el celular el hero vertical recorta casi dos tercios
 * del video apaisado, y sus ~3,7 MB romperían el presupuesto de datos de la portada (1 MiB,
 * `lighthouserc.json`, US7.2): allí queda la imagen, que ya es su primer fotograma.
 */
export const CONSULTA_VIDEO_HERO = '(min-width: 641px)';

export function HeroVideo({ src, tipo = 'video/mp4' }: { src: string; tipo?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [cargar, setCargar] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (
      !matchMedia(CONSULTA_VIDEO_HERO).matches ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      conexion?.saveData
    )
      return;
    const iniciar = () => setCargar(true);
    if (document.readyState === 'complete') {
      iniciar();
      return;
    }
    window.addEventListener('load', iniciar, { once: true });
    return () => window.removeEventListener('load', iniciar);
  }, []);

  useEffect(() => {
    if (!cargar) return;
    // Safari exige `muted` como propiedad (no solo atributo) para permitir el autoplay.
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    video.play().catch(() => {});
  }, [cargar]);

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
      <source src={src} type={tipo} />
    </video>
  );
}
