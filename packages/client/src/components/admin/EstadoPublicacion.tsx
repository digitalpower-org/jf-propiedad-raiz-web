import styles from './EstadoPublicacion.module.css';

/** «Activo» en verde u «Oculto» en grafito, como texto y no como insignia (DESIGN-SYSTEM §5.11). */
export function EstadoPublicacion({ activo }: { readonly activo: boolean }) {
  return (
    <span className={styles.estado} data-activo={activo}>
      {activo ? 'Activo' : 'Oculto'}
    </span>
  );
}
