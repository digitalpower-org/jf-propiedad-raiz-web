import {
  BathtubIcon,
  BedIcon,
  CalendarBlankIcon,
  CarIcon,
  ChartBarIcon,
  MoneyIcon,
  PackageIcon,
  PaintRollerIcon,
  ReceiptIcon,
  RulerIcon,
  SelectionAllIcon,
  SwimmingPoolIcon,
} from '@phosphor-icons/react/ssr';

export const SPEC_ICONS = {
  areaConstruida: RulerIcon,
  areaLote: SelectionAllIcon,
  dormitorios: BedIcon,
  banos: BathtubIcon,
  parqueaderos: CarIcon,
  estrato: ChartBarIcon,
  antiguedad: CalendarBlankIcon,
  administracion: MoneyIcon,
  predial: ReceiptIcon,
  deposito: PackageIcon,
  amenidades: SwimmingPoolIcon,
  acabados: PaintRollerIcon,
} as const;
