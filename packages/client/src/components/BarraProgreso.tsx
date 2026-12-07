'use client';

import { useEffect, useState } from 'react';
import { barraProgreso } from '@/lib/barra-progreso';
import styles from './BarraProgreso.module.css';

type Fase = 'quieta' | 'activa' | 'completa';

/**
 * Barra de progreso superior de las páginas públicas (AC2.2.4), sin Mantine. Al terminar se llena y
 * se desvanece; al volver a quieta regresa a cero sin animación.
 */
export function BarraProgreso() {
  const [fase, setFase] = useState<Fase>(() => (barraProgreso.activa() ? 'activa' : 'quieta'));

  useEffect(() => {
    let cierre: ReturnType<typeof setTimeout> | undefined;
    const quitar = barraProgreso.suscribir((activa) => {
      clearTimeout(cierre);
      if (activa) {
        setFase('activa');
        return;
      }
      setFase((actual) => (actual === 'activa' ? 'completa' : actual));
      cierre = setTimeout(() => setFase('quieta'), 500);
    });
    return () => {
      clearTimeout(cierre);
      quitar();
    };
  }, []);

  const clase = [
    styles.contenedor,
    fase === 'activa' ? styles.activa : '',
    fase === 'completa' ? styles.completa : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={clase} aria-hidden="true">
      <div className={styles.barra} role="progressbar" aria-label="Cargando" />
    </div>
  );
}
