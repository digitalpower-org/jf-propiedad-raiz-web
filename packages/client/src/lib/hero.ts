/**
 * Video de fondo del hero de la portada (`public/videos/…`). Mientras sea `null` el hero muestra
 * solo la imagen. El póster es la imagen del hero: debe ser el primer fotograma del video.
 *
 * Video actual (2026-12-18): toma aérea de Rionegro del canal «Vamos Conociendo» (YouTube
 * k1ttLOtJ1aY, 05:50–06:25), usada con permiso del autor. Se quitó el 19 % inferior (su marca de
 * agua) y quedó en 1280×582, 24 fps, H.264 sin audio (~3,7 MB). Póster: `hero-{480,800,1280}.webp`,
 * su primer fotograma.
 */
export const VIDEO_HERO: string | null = '/videos/hero.mp4';

/**
 * Versión para el celular (2026-12-19), que no se carga con mala señal (ver `HeroVideo`): el centro
 * del mismo video (480×582 desde x=400, la parte que el hero vertical deja ver), en 360×436,
 * H.264 a ~170 kbit/s sin audio (~760 KB). Su primer fotograma coincide con el centro del póster.
 */
export const VIDEO_HERO_MOVIL: string | null = '/videos/hero-movil.mp4';
