import type { ReactNode } from 'react';
import styles from './ConsignmentForm.module.css';

/** Atributos que el control nativo recibe para quedar unido a su etiqueta y a su error. */
export interface AtributosCampo {
  readonly id: string;
  readonly required?: boolean | undefined;
  readonly 'aria-invalid'?: true | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly className: string;
}

interface CampoConsignaProps {
  readonly id: string;
  readonly etiqueta: string;
  readonly requerido?: boolean | undefined;
  readonly error?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly children: (atributos: AtributosCampo) => ReactNode;
}

/**
 * Etiqueta, control y error de un campo del formulario de consignación (AC3.1.2), sin Mantine
 * (AC7.2.1). El error queda como descripción accesible del control y el asterisco no se lee.
 */
export function CampoConsigna({
  id,
  etiqueta,
  requerido,
  error,
  className,
  children,
}: CampoConsignaProps) {
  const idError = `${id}-error`;
  const conError = Boolean(error);
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={id} className={styles.label}>
        {etiqueta}
        {requerido && (
          <span className={styles.asterisco} aria-hidden="true">
            {' *'}
          </span>
        )}
      </label>
      {children({
        id,
        required: requerido,
        'aria-invalid': conError ? true : undefined,
        'aria-describedby': conError ? idError : undefined,
        className: styles.input ?? '',
      })}
      {conError && (
        <p id={idError} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
