import type { Icon } from '@phosphor-icons/react';
import styles from './SpecList.module.css';

export interface Spec {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly icon: Icon;
  /** Texto largo (como los acabados): ya no ocupa la fila completa, envuelve dentro de su chip. */
  readonly wide?: boolean;
}

interface SpecListProps {
  readonly specs: readonly Spec[];
  readonly size?: 'md' | 'sm';
}

/**
 * Características como icono + valor. El nombre sigue en el DOM para lectores de pantalla y se
 * ve como tooltip al pasar el cursor, o al tocar o enfocar (en móvil no hay hover).
 */
export function SpecList({ specs, size = 'md' }: SpecListProps) {
  if (specs.length === 0) return null;

  return (
    <dl className={styles.list} data-size={size}>
      {specs.map(({ key, label, value, icon: SpecIcon, wide }) => (
        <div key={key} className={styles.item} data-spec={key} data-wide={wide} tabIndex={0}>
          <dt className={styles.name}>{label}</dt>
          <dd className={styles.value}>
            <SpecIcon className={styles.icon} aria-hidden="true" />
            <span>{value}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
