import { LogoSinMenu } from './LogoSinMenu';
import styles from './ErrorScreen.module.css';

export interface ErrorScreenProps {
  readonly title: string;
  readonly body: string;
  readonly retryLabel: string;
  readonly homeLabel: string;
  readonly homeHref: string;
  /** «Código de referencia» discreto (AC5.4.5); nunca el mensaje ni el stack (AC5.4.11). */
  readonly reference?: string | undefined;
  readonly onRetry: () => void;
  /** Logo siempre (sin layout: `global-error`); por omisión solo donde no hay menú (panel). */
  readonly logo?: 'siempre' | 'sin-menu';
}

/** AC5.4.8: pantalla de error de render con botón para volver a cargar. */
export function ErrorScreen({
  title,
  body,
  retryLabel,
  homeLabel,
  homeHref,
  reference,
  onRetry,
  logo = 'sin-menu',
}: ErrorScreenProps) {
  return (
    <div className={styles.page} role="alert">
      <div className={styles.content}>
        <LogoSinMenu siempre={logo === 'siempre'} />
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.body}>{body}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.retry} onClick={onRetry}>
            {retryLabel}
          </button>
          <a href={homeHref} className={styles.home}>
            {homeLabel}
          </a>
        </div>
        {reference && <p className={styles.reference}>{reference}</p>}
      </div>
    </div>
  );
}
