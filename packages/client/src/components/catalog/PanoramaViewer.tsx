'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Panorama, DerivadoImagen } from '@jf/shared-types';
// Estilos del visor (lienzo, controles, pantalla completa). Sin ellos Pannellum no se ve bien.
import 'pannellum/build/pannellum.css';
import media from './MediaSeccion.module.css';
import styles from './PanoramaViewer.module.css';
import { urlMedia } from '@/lib/media-url';

interface PanoramaViewerProps {
  readonly panoramas?: readonly Panorama[] | undefined;
  readonly locale: 'es' | 'en';
}

/** Lo que se usa de la instancia de Pannellum. */
interface VisorPannellum {
  on(evento: 'load' | 'error', manejador: (mensaje?: string) => void): VisorPannellum;
  destroy(): void;
}

interface LibPannellum {
  viewer(contenedor: HTMLElement, opciones: Record<string, unknown>): VisorPannellum;
}

type Estado = 'cargando' | 'listo' | 'error';

/**
 * Pannellum no exporta nada: al importarlo se registra en `window.pannellum`. Se descarga solo al
 * abrir la primera panorámica (AC7.3.7).
 */
async function cargarPannellum(): Promise<LibPannellum> {
  await import('pannellum');
  const lib = (window as unknown as { pannellum?: LibPannellum }).pannellum;
  if (!lib) throw new Error('pannellum no se registró');
  return lib;
}

/**
 * Derivado que se muestra: el más grande que el equipo maneja con soltura. En pantallas angostas
 * (celulares) basta con 2048 px y se descarga mucho menos; en escritorio, hasta 4096 px.
 */
function derivadoParaPantalla(derivados: readonly DerivadoImagen[]): DerivadoImagen | undefined {
  const tope = typeof window !== 'undefined' && window.innerWidth < 768 ? 2048 : 4096;
  const ordenados = [...derivados].sort((a, b) => a.ancho - b.ancho);
  return ordenados.filter((d) => d.ancho <= tope).at(-1) ?? ordenados[0];
}

/**
 * Miniatura de la tarjeta: el derivado de 640 px (o el más pequeño), unos pocos KB. La panorámica
 * completa (hasta 4096 px) sigue sin descargarse hasta pulsar «Ver en 360°» (AC7.3.7).
 */
function miniatura(derivados: readonly DerivadoImagen[]): DerivadoImagen | undefined {
  const ordenados = [...derivados].sort((a, b) => a.ancho - b.ancho);
  return ordenados.find((d) => d.ancho >= 640 && d.ancho <= 1280) ?? ordenados[0];
}

/** Imagen genérica de marca (ya la usa el home) si la miniatura falta o no carga. */
const MINIATURA_GENERICA = { src: '/images/hero-default-480.webp', ancho: 480, alto: 320 };

function MiniaturaTour({ mini }: { readonly mini: DerivadoImagen | undefined }) {
  const [fallo, setFallo] = useState(false);
  const generica = fallo || !mini;
  // Si la imagen falló antes de hidratar, React no ve el `error`: se revisa al montar.
  const revisar = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0) setFallo(true);
  }, []);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- derivado WebP ya optimizado
    <img
      ref={generica ? undefined : revisar}
      data-testid="miniatura-360"
      data-generica={generica || undefined}
      src={generica ? MINIATURA_GENERICA.src : urlMedia(mini.clave, 'panorama')}
      width={generica ? MINIATURA_GENERICA.ancho : mini.ancho}
      height={generica ? MINIATURA_GENERICA.alto : mini.alto}
      alt=""
      loading="lazy"
      decoding="async"
      onError={generica ? undefined : () => setFallo(true)}
      className={generica ? `${styles.miniatura} ${styles.generica}` : styles.miniatura}
    />
  );
}

/**
 * Icono «Panorama» de Phosphor (peso regular, MIT) en línea: importar el componente sumaría
 * ~1,8 KB gz a la ficha, que va justa de presupuesto de JS.
 */
function IconoPanorama() {
  return (
    <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
      <path d="M241.75,51.32a15.88,15.88,0,0,0-13.86-2.77l-3.48.94C205.61,54.56,170.61,64,128,64S50.39,54.56,31.59,49.49l-3.48-.94A16,16,0,0,0,8,64V192a16,16,0,0,0,16,16,16.22,16.22,0,0,0,4.18-.55l3.18-.86C50.13,201.49,85.17,192,128,192s77.87,9.49,96.69,14.59l3.18.86A16,16,0,0,0,248,192V64A15.9,15.9,0,0,0,241.75,51.32ZM27.42,64.93C46.94,70.2,83.27,80,128,80s81.06-9.8,100.58-15.07L232,64V182.76l-58.07-58.07a16,16,0,0,0-22.63,0l-20,20-44-44a16,16,0,0,0-22.62,0L24,141.37V64ZM213.84,187.21a391.22,391.22,0,0,0-49-9L142.63,156l20-20ZM27.13,191.14,24,192V164l52-52,64.25,64.25q-6-.24-12.25-.25C83,176,45.28,186.23,27.13,191.14ZM192,108a12,12,0,1,1,12,12A12,12,0,0,1,192,108Z" />
    </svg>
  );
}

export function PanoramaViewer({ panoramas }: PanoramaViewerProps) {
  const t = useTranslations('property');
  const tituloId = useId();
  const [abierta, setAbierta] = useState<number | null>(null);
  const [estado, setEstado] = useState<Estado>('cargando');
  const contenedorRef = useRef<HTMLDivElement>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const disparadorRef = useRef<HTMLButtonElement | null>(null);

  const cerrar = useCallback(() => {
    setAbierta(null);
    // El foco vuelve al botón que abrió el tour.
    disparadorRef.current?.focus();
  }, []);

  // Crea el visor cuando el modal está en pantalla y lo destruye al cerrar o cambiar de panorámica.
  useEffect(() => {
    if (abierta === null) return;
    const panorama = panoramas?.[abierta];
    const derivado = panorama ? derivadoParaPantalla(panorama.derivados) : undefined;
    const contenedor = contenedorRef.current;
    if (!derivado || !contenedor) {
      setEstado('error');
      return;
    }

    let visor: VisorPannellum | null = null;
    let cancelado = false;
    setEstado('cargando');

    cargarPannellum()
      .then((lib) => {
        if (cancelado) return;
        // Campo de visión horizontal: en vertical (celular) uno ancho deforma mucho la imagen.
        const vertical = contenedor.clientHeight > contenedor.clientWidth;
        visor = lib.viewer(contenedor, {
          type: 'equirectangular',
          panorama: urlMedia(derivado.clave, 'panorama'),
          autoLoad: true,
          // Cargando y errores los muestra el modal, en el idioma de la página.
          showControls: true,
          showZoomCtrl: true,
          showFullscreenCtrl: true,
          keyboardZoom: true,
          mouseZoom: true,
          hfov: vertical ? 65 : 100,
          minHfov: vertical ? 35 : 50,
          maxHfov: vertical ? 90 : 120,
          autoRotate: -2,
          autoRotateInactivityDelay: 3000,
          compass: false,
        });
        visor.on('load', () => !cancelado && setEstado('listo'));
        visor.on('error', () => !cancelado && setEstado('error'));
      })
      .catch(() => !cancelado && setEstado('error'));

    return () => {
      cancelado = true;
      visor?.destroy();
    };
  }, [abierta, panoramas]);

  // Modal: Escape cierra, el foco entra al botón de cerrar y el fondo no se desplaza.
  useEffect(() => {
    if (abierta === null) return;
    cerrarRef.current?.focus();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrar();
    };
    const desbordeAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      document.body.style.overflow = desbordeAnterior;
    };
  }, [abierta, cerrar]);

  if (!panoramas || panoramas.length === 0) return null;

  return (
    <section className={media.section} aria-labelledby={tituloId}>
      <h2 id={tituloId} className={media.title}>
        <span className={media.icono} aria-hidden="true">
          <IconoPanorama />
        </span>
        {t('virtualTour')}
      </h2>
      <div className={media.grid} role="list">
        {/* AC7.3.7: la tarjeta solo descarga una miniatura liviana; la panorámica (hasta 4096 px)
            se carga al pulsar. El botón siempre se ve, también en pantallas táctiles sin hover
            (AC7.1.9). */}
        {panoramas.map((panorama, index) => {
          const mini = miniatura(panorama.derivados);
          return (
            <div key={index} className={media.card} role="listitem">
              <div className={styles.thumbnailWrapper}>
                {/* Oro metálico como «Destacado»: el único oro de la pantalla. */}
                <span className={styles.insignia} aria-hidden="true">
                  360°
                </span>
                <MiniaturaTour mini={mini} />
                <button
                  type="button"
                  className={styles.viewBtn}
                  onClick={(e) => {
                    disparadorRef.current = e.currentTarget;
                    setAbierta(index);
                  }}
                  aria-label={`${t('viewIn360')} ${index + 1}. ${t('heavyLoad')}`}
                >
                  <span className={styles.pildora}>
                    <IconoPanorama />
                    {t('viewIn360')} {index + 1}
                  </span>
                  <span className={styles.aviso}>{t('heavyLoad')}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {abierta !== null && (
        <div
          className={styles.modalOverlay}
          onClick={cerrar}
          role="dialog"
          aria-modal="true"
          aria-label={`${t('virtualTour')} ${abierta + 1}`}
        >
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <button
              ref={cerrarRef}
              type="button"
              className={styles.modalClose}
              onClick={cerrar}
              aria-label={t('closeTour')}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
            <div
              className={styles.modalContent}
              ref={contenedorRef}
              data-testid="visor-360"
              data-estado={estado}
            />
            {estado !== 'listo' && (
              <p className={styles.estado} role={estado === 'error' ? 'alert' : 'status'}>
                {estado === 'error' ? t('panoramaError') : t('panoramaLoading')}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
