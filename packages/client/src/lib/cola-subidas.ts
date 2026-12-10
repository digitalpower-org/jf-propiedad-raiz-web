/**
 * Subidas del panel con datos móviles (US7.5): como máximo 2 a la vez (AC7.5.3) y, aunque
 * terminen en otro orden, se agregan en el orden en que se eligieron. Una que falla no detiene a
 * las demás (AC7.5.4): sale de la fila y, si se reintenta, se agrega al final.
 */

export const SUBIDAS_EN_PARALELO = 2;

/** Ejecuta las tareas con como máximo `limite` a la vez. Cada tarea maneja sus propios errores. */
export async function ejecutarConLimite(
  tareas: readonly (() => Promise<void>)[],
  limite = SUBIDAS_EN_PARALELO,
): Promise<void> {
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < tareas.length) {
      const tarea = tareas[siguiente++]!;
      await tarea();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, tareas.length) }, trabajador));
}

export interface Lista<T> {
  readonly id: number;
  readonly valor: T;
}

/** Orden de llegada de las subidas: entrega los resultados en el orden en que se eligieron. */
export class ColaEnOrden<T> {
  private readonly orden: number[] = [];
  private readonly listos = new Map<number, T>();

  agregar(ids: readonly number[]): void {
    this.orden.push(...ids);
  }

  /** Marca una subida como terminada y devuelve las que ya se pueden agregar, en orden. */
  completar(id: number, valor: T): Lista<T>[] {
    if (!this.orden.includes(id)) return [{ id, valor }];
    this.listos.set(id, valor);
    return this.sacarListas();
  }

  /** Una subida fallida deja de bloquear a las siguientes. */
  fallar(id: number): Lista<T>[] {
    const i = this.orden.indexOf(id);
    if (i >= 0) this.orden.splice(i, 1);
    return this.sacarListas();
  }

  private sacarListas(): Lista<T>[] {
    const salida: Lista<T>[] = [];
    while (this.orden.length > 0 && this.listos.has(this.orden[0]!)) {
      const id = this.orden.shift()!;
      salida.push({ id, valor: this.listos.get(id)! });
      this.listos.delete(id);
    }
    return salida;
  }
}
