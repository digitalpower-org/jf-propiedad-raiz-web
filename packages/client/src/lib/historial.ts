/** Lo único que se usa de la Navigation API; los tipos DOM de TypeScript 5 no la incluyen. */
interface EntradaHistorial {
  readonly url: string | null;
  readonly index: number;
}

interface NavegacionDelNavegador {
  readonly currentEntry: EntradaHistorial | null;
  entries(): readonly EntradaHistorial[];
}

declare global {
  interface Window {
    readonly navigation?: NavegacionDelNavegador;
  }
}

/**
 * Indica si la entrada anterior del historial es `ruta` (sin contar filtros). Los navegadores sin
 * Navigation API responden `false`, y quien pregunta usa el enlace normal.
 */
export function vieneDe(ruta: string): boolean {
  const navegacion = window.navigation;
  const actual = navegacion?.currentEntry;
  if (!navegacion || !actual) return false;
  const anterior = navegacion.entries()[actual.index - 1];
  return !!anterior?.url && new URL(anterior.url).pathname === ruta;
}
