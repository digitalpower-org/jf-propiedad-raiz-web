import type { EmpresaAliada } from '@/server/aliados';
import { derivadoHasta, urlMedia } from '@/lib/media-url';

import styles from './EmpresaAliadaLogo.module.css';

/** Logo de una empresa aliada (o su nombre, si no tiene), con enlace a su página si la indicó. */
export function EmpresaAliadaLogo({ empresa }: { readonly empresa: EmpresaAliada }) {
  // 640 px: el doble de los 180 px visibles también en pantallas de alta densidad.
  const logo = empresa.logo && derivadoHasta(empresa.logo.derivados, 640);
  const contenido = logo ? (
    // eslint-disable-next-line @next/next/no-img-element -- derivado WebP ya generado por el backend
    <img
      src={urlMedia(logo.clave)}
      alt={empresa.nombre}
      width={logo.ancho}
      height={logo.alto}
      loading="lazy"
      className={styles.logo}
    />
  ) : (
    <span className={styles.nombre}>{empresa.nombre}</span>
  );

  if (!empresa.enlace) return <span className={styles.empresa}>{contenido}</span>;
  return (
    <a
      href={empresa.enlace}
      className={styles.empresa}
      target="_blank"
      rel="noopener noreferrer nofollow"
    >
      {contenido}
    </a>
  );
}
