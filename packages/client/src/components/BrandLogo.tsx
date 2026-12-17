import Image from 'next/image';

import { LOGO_ALTO, LOGO_ANCHO, LOGO_SRC } from '@/lib/logo';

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
