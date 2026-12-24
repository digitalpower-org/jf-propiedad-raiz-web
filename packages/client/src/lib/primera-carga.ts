/**
 * Cuándo terminó la primera carga y qué tan buena es la señal, para lo pesado que puede esperar
 * (hoy, el video del hero).
 */
interface Conexion {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
  /** Mbit/s estimados por el navegador. */
  readonly downlink?: number;
}

/** Tiempo sin que termine ninguna descarga para dar por cerrada la primera carga. */
export const RED_EN_CALMA_MS = 1000;

const TIPOS_LENTOS = ['slow-2g', '2g', '3g'];
const DESCARGA_MINIMA_MBPS = 1.5;
const CARGA_LENTA_MS = 5000;

/** Solo existe en Chrome y derivados; en Safari y Firefox es `undefined`. */
export function conexionDelNavegador(): Conexion | undefined {
  const nav: Navigator & { connection?: Conexion } = navigator;
  return nav.connection;
}

/**
 * ¿La señal es mala? Lo dice el navegador donde puede. En los demás (iPhone) se juzga por lo que
 * tardó en bajar esta misma página, desde el primer byte: así no cuenta la demora del servidor.
 */
export function senalMala(): boolean {
  const conexion = conexionDelNavegador();
  if (TIPOS_LENTOS.includes(conexion?.effectiveType ?? '')) return true;
  if (conexion?.downlink !== undefined) return conexion.downlink < DESCARGA_MINIMA_MBPS;
  const [carga] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return carga !== undefined && carga.loadEventStart - carga.responseStart > CARGA_LENTA_MS;
}

/**
 * Llama a `listo` cuando la página terminó de cargar (`load`: imagen del hero, estilos, fuentes y
 * JavaScript) y la red lleva `RED_EN_CALMA_MS` en calma. Devuelve cómo cancelarlo.
 */
export function esperarPrimeraCarga(listo: () => void): () => void {
  let calma: ReturnType<typeof setTimeout> | undefined;
  let observador: PerformanceObserver | undefined;

  const terminar = () => {
    observador?.disconnect();
    listo();
  };
  const reiniciarCalma = () => {
    clearTimeout(calma);
    calma = setTimeout(terminar, RED_EN_CALMA_MS);
  };
  const alCargar = () => {
    reiniciarCalma();
    if (typeof PerformanceObserver === 'undefined') return;
    observador = new PerformanceObserver(reiniciarCalma);
    observador.observe({ type: 'resource' });
  };

  if (document.readyState === 'complete') alCargar();
  else window.addEventListener('load', alCargar, { once: true });

  return () => {
    window.removeEventListener('load', alCargar);
    observador?.disconnect();
    clearTimeout(calma);
  };
}
