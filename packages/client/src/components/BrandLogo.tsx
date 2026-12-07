import Image from 'next/image';

// WebP de 10 KB en lugar del PNG original de 36 KB (se descarga en todas las páginas, AC7.2.1).
const LOGO_SRC = '/images/logo-jfpr.webp';
const LOGO_ANCHO = 203;
const LOGO_ALTO = 120;

interface BrandLogoProps {
  readonly className?: string | undefined;
  readonly alt?: string | undefined;
  readonly priority?: boolean;
}

/**
 * Isotipo de la marca. Decorativo por defecto (alt vacío): el nombre va en texto a su lado.
 * Si no hay texto al lado, el llamador pasa `alt` con el nombre de la marca.
 */
export function BrandLogo({ className, alt = '', priority = false }: BrandLogoProps) {
  return (
    <Image
      src={LOGO_SRC}
      alt={alt}
      width={LOGO_ANCHO}
      height={LOGO_ALTO}
      className={className}
      priority={priority}
    />
  );
}
