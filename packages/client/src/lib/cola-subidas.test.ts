import { describe, expect, it } from 'vitest';
import { ColaEnOrden, ejecutarConLimite } from './cola-subidas';

/** Promesa que se resuelve desde fuera. */
function diferida() {
  let resolver!: () => void;
  const promesa = new Promise<void>((r) => (resolver = r));
  return { promesa, resolver };
}

describe('ejecutarConLimite (AC7.5.3)', () => {
  it('nunca corre más de 2 tareas a la vez y las corre todas', async () => {
    let activas = 0;
    let maximo = 0;
    const hechas: number[] = [];
    const esperas = Array.from({ length: 5 }, diferida);
    const tareas = esperas.map((espera, i) => async () => {
      activas++;
      maximo = Math.max(maximo, activas);
      await espera.promesa;
      activas--;
      hechas.push(i);
    });

    const todo = ejecutarConLimite(tareas);
    for (const espera of esperas) {
      await Promise.resolve();
      espera.resolver();
    }
    await todo;

    expect(maximo).toBe(2);
    expect(hechas.sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it('sin tareas termina enseguida', async () => {
    await expect(ejecutarConLimite([])).resolves.toBeUndefined();
  });
});

describe('ColaEnOrden', () => {
  it('entrega en el orden en que se eligieron aunque terminen al revés', () => {
    const cola = new ColaEnOrden<string>();
    cola.agregar([1, 2, 3]);

    expect(cola.completar(2, 'b')).toEqual([]);
    expect(cola.completar(3, 'c')).toEqual([]);
    expect(cola.completar(1, 'a')).toEqual([
      { id: 1, valor: 'a' },
      { id: 2, valor: 'b' },
      { id: 3, valor: 'c' },
    ]);
  });

  it('AC7.5.4 | una que falla no detiene a las siguientes', () => {
    const cola = new ColaEnOrden<string>();
    cola.agregar([1, 2]);

    expect(cola.completar(2, 'b')).toEqual([]);
    expect(cola.fallar(1)).toEqual([{ id: 2, valor: 'b' }]);
  });

  it('una que no está en la fila (reintento) se entrega de inmediato', () => {
    const cola = new ColaEnOrden<string>();
    expect(cola.completar(7, 'x')).toEqual([{ id: 7, valor: 'x' }]);
  });
});
