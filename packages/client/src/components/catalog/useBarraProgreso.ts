import { useEffect } from 'react';
import { barraProgreso } from '@/lib/barra-progreso';

/** AC2.2.4: barra de progreso mientras `activa` sea `true`. */
export function useBarraProgreso(activa: boolean): void {
  useEffect(() => {
    if (!activa) return undefined;
    barraProgreso.start();
    return () => barraProgreso.complete();
  }, [activa]);
}
