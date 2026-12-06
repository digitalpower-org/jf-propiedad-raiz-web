import {
  AirplaneTiltIcon,
  BinocularsIcon,
  BusIcon,
  FirstAidIcon,
  ForkKnifeIcon,
  GraduationCapIcon,
  MapPinSimpleAreaIcon,
  MountainsIcon,
  RoadHorizonIcon,
  ShoppingBagIcon,
  SoccerBallIcon,
} from '@phosphor-icons/react/ssr';
import type { Icon } from '@phosphor-icons/react';
import type { PuntoInteresCategoria } from '@jf/shared-types';
import { categoriaPuntoInteres } from '@/lib/puntos-interes';

const ICONOS: Record<PuntoInteresCategoria, Icon> = {
  EDUCACION: GraduationCapIcon,
  SALUD: FirstAidIcon,
  TRANSPORTE_PUBLICO: BusIcon,
  AVENIDA_PRINCIPAL: RoadHorizonIcon,
  AEROPUERTO: AirplaneTiltIcon,
  ZONA_COMERCIAL: ShoppingBagIcon,
  GASTRONOMIA: ForkKnifeIcon,
  NATURALEZA: MountainsIcon,
  TURISMO: BinocularsIcon,
  DEPORTE_RECREACION: SoccerBallIcon,
};

interface IconoPuntoInteresProps {
  /** Sin categoría o con una desconocida (ítem personalizado) se usa un marcador de mapa neutro. */
  readonly categoria?: string | undefined;
  readonly size?: number;
}

/** Icono de un punto de interés (AC2.4.4); decorativo: el texto va al lado. */
export function IconoPuntoInteres({ categoria, size = 20 }: IconoPuntoInteresProps) {
  const conocida = categoriaPuntoInteres(categoria);
  const Componente = conocida ? ICONOS[conocida.value] : MapPinSimpleAreaIcon;
  return <Componente size={size} aria-hidden />;
}
