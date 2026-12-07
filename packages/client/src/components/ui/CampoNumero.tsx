'use client';

import type { InputHTMLAttributes } from 'react';
import campos from './Campos.module.css';

type Atributos = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>;

interface CampoNumeroProps extends Atributos {
  /** Solo dígitos (`''` = vacío). */
  readonly value: string;
  readonly onValueChange: (digitos: string) => void;
  /** Separador de miles al mostrar (precios). Sin él, el número se muestra tal cual. */
  readonly separadorMiles?: '.' | ',';
  /** Máximo de dígitos aceptados. */
  readonly maxDigitos?: number;
}

/** Agrupa de a tres desde la derecha: `1500000` → `1.500.000`. */
export function conMiles(digitos: string, separador: '.' | ','): string {
  return digitos.replace(/\B(?=(\d{3})+(?!\d))/g, separador);
}

/**
 * Entero no negativo con teclado numérico en el celular (`inputMode="numeric"`). Reemplaza al
 * NumberInput de Mantine en las páginas públicas: guarda solo dígitos, ignora signos y decimales,
 * y con `separadorMiles` los muestra agrupados mientras se escribe.
 */
export function CampoNumero({
  value,
  onValueChange,
  separadorMiles,
  maxDigitos = 13,
  className,
  ...resto
}: CampoNumeroProps) {
  const mostrado = separadorMiles ? conMiles(value, separadorMiles) : value;
  return (
    <input
      {...resto}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={`${campos.campo}${className ? ` ${className}` : ''}`}
      value={mostrado}
      onChange={(e) => {
        const digitos = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
        onValueChange(digitos.slice(0, maxDigitos));
      }}
    />
  );
}
