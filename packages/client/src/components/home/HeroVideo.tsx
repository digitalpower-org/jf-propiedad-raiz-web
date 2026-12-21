'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './HeroVideo.module.css';

/**
 * Video de fondo del hero. La imagen del hero (su primer fotograma) sigue siendo el LCP: el video
 * no se pide hasta que la página terminó de cargar y aparece con un fundido cuando ya se está
 * reproduciendo. Con «reducir movimiento» o ahorro de datos no se carga.
 *
 * Desde 641 px (tableta y escritorio) se carga `src`. En el celular se carga `srcMovil`, una versión
 * vertical y ligera, y solo si el navegador confirma Wi-Fi o cable (`navigator.connection.type`):
 * con datos móviles el video completo rompería el presupuesto de la portada (1 MiB,
 * `lighthouserc.json`, US7.2). Safari (iPhone) y Firefox no exponen el tipo de conexión, así que
 * allí, sin poder confirmar Wi-Fi, queda la imagen, que ya es su primer fotograma.
 */
export const CONSULTA_VIDEO_HERO = '(min-width: 641px)';

const CONEXIONES_SIN_DATOS_MOVILES = ['wifi', 'ethernet'];

type ConexionDeRed = { saveData?: boolean; type?: string };

/** Qué video toca según el ancho y la conexión; `null` = ninguno (queda la imagen). */
export function elegirVideoHero(src: string, srcMovil?: string | null): string | null {
  const conexion = (navigator as Navigator & { connection?: ConexionDeRed }).connection;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || conexion?.saveData) return null;
  if (matchMedia(CONSULTA_VIDEO_HERO).matches) return src;
  const enWifi = CONEXIONES_SIN_DATOS_MOVILES.includes(conexion?.type ?? '');
  return srcMovil && enWifi ? srcMovil : null;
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

  useEffect(() => {
    const elegido = elegirVideoHero(src, srcMovil);
    if (!elegido) return;
    const iniciar = () => setCargar(elegido);
    if (document.readyState === 'complete') {
      iniciar();
      return;
    }
    window.addEventListener('load', iniciar, { once: true });
    return () => window.removeEventListener('load', iniciar);
  }, [src, srcMovil]);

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
      <source src={cargar} type={tipo} />
    </video>
  );
}
