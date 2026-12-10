import type { CSSProperties, ReactNode } from 'react';
import styles from './Hueso.module.css';

interface HuesoProps {
  readonly width?: CSSProperties['width'] | undefined;
  readonly height?: CSSProperties['height'] | undefined;
  /** Sin esquinas redondeadas (la imagen de la tarjeta). */
  readonly cuadrado?: boolean;
  readonly className?: string | undefined;
  readonly children?: ReactNode;
  readonly 'data-testid'?: string;
}

/** Bloque gris de carga; con `children` toma su tamaño sin mostrarlos. */
export function Hueso({ width, height, cuadrado, className, children, ...resto }: HuesoProps) {
  const clases = [styles.hueso, cuadrado ? styles.cuadrado : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <span className={clases} style={{ width, height }} data-testid={resto['data-testid']}>
      {children}
    </span>
  );
}
