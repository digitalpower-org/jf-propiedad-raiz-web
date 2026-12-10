/**
 * Estado de la barra de progreso superior (AC2.2.4). Reemplaza a `@mantine/nprogress` en las
 * páginas públicas: un contador de cargas en curso y suscriptores, sin dependencias.
 */
type Oyente = (activa: boolean) => void;

let enCurso = 0;
const oyentes = new Set<Oyente>();

function avisar(): void {
  const activa = enCurso > 0;
  for (const oyente of oyentes) oyente(activa);
}

export const barraProgreso = {
  /** Empieza (o suma) una carga. */
  start(): void {
    enCurso += 1;
    avisar();
  },
  /** Termina una carga; la barra se completa cuando no queda ninguna. */
  complete(): void {
    enCurso = Math.max(0, enCurso - 1);
    avisar();
  },
  /** Vuelve a cero sin animación de cierre. */
  reset(): void {
    enCurso = 0;
    avisar();
  },
  activa(): boolean {
    return enCurso > 0;
  },
  suscribir(oyente: Oyente): () => void {
    oyentes.add(oyente);
    return () => {
      oyentes.delete(oyente);
    };
  },
};
