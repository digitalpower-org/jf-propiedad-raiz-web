'use client';

import { useRef, useState } from 'react';
import { ErrorSubida } from '@/lib/admin-fotos';
import { ColaEnOrden, ejecutarConLimite, type Lista } from '@/lib/cola-subidas';

export interface Pendiente {
  readonly id: number;
  readonly archivo: File;
  readonly progreso: number;
  readonly error?: string | undefined;
  /** Si la subida terminó pero falló la confirmación, se reintenta solo la confirmación. */
  readonly key?: string | undefined;
}

interface Opciones<T> {
  readonly subir: (archivo: File, onProgreso: (porcentaje: number) => void) => Promise<T>;
  readonly reintentar: (key: string) => Promise<T>;
  /** Recibe las imágenes ya subidas, en el orden en que se eligieron. */
  readonly alTerminar: (nuevas: T[]) => void;
  /** Mensaje cuando el error no trae uno propio. */
  readonly mensajeError: string;
}

/**
 * Cola de subidas de fotos y panorámicas (AC4.2.1, AC4.2.6, AC7.5.3, AC7.5.4): 2 a la vez, barra
 * de progreso por archivo, «Reintentar» por archivo y sin bloquear a las demás.
 */
export function useSubidas<T>({ subir, reintentar, alTerminar, mensajeError }: Opciones<T>) {
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const siguienteId = useRef(0);
  const cola = useRef(new ColaEnOrden<T>());

  const actualizar = (id: number, cambios: Partial<Pendiente>) =>
    setPendientes((lista) => lista.map((p) => (p.id === id ? { ...p, ...cambios } : p)));
  const descartar = (id: number) => setPendientes((lista) => lista.filter((p) => p.id !== id));

  const entregar = (listas: Lista<T>[]) => {
    if (listas.length === 0) return;
    alTerminar(listas.map((l) => l.valor));
    const ids = new Set(listas.map((l) => l.id));
    setPendientes((lista) => lista.filter((p) => !ids.has(p.id)));
  };

  const fallo = (id: number, error: unknown) => {
    const mensaje = error instanceof ErrorSubida ? error.message : mensajeError;
    const key = error instanceof ErrorSubida ? error.key : undefined;
    actualizar(id, { error: mensaje, ...(key ? { key } : {}) });
  };

  const intentar = async (p: Pendiente) => {
    try {
      const valor = await subir(p.archivo, (progreso) => actualizar(p.id, { progreso }));
      entregar(cola.current.completar(p.id, valor));
    } catch (error) {
      fallo(p.id, error);
      entregar(cola.current.fallar(p.id));
    }
  };

  const agregar = async (archivos: readonly File[]) => {
    const nuevos = archivos.map((archivo) => ({ id: siguienteId.current++, archivo, progreso: 0 }));
    if (nuevos.length === 0) return;
    cola.current.agregar(nuevos.map((p) => p.id));
    setPendientes((lista) => [...lista, ...nuevos]);
    await ejecutarConLimite(nuevos.map((p) => () => intentar(p)));
  };

  /** Una fallida que se reintenta y sube se agrega al final. */
  const reintentarPendiente = async (p: Pendiente) => {
    actualizar(p.id, { error: undefined, progreso: 0 });
    try {
      const valor = p.key
        ? await reintentar(p.key)
        : await subir(p.archivo, (progreso) => actualizar(p.id, { progreso }));
      entregar([{ id: p.id, valor }]);
    } catch (error) {
      fallo(p.id, error);
    }
  };

  return { pendientes, agregar, reintentar: reintentarPendiente, descartar };
}
