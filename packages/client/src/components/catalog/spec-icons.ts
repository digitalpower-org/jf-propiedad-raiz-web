import {
  BathtubIcon,
  BedIcon,
  CalendarBlankIcon,
  CarIcon,
  ChartBarIcon,
  MoneyIcon,
  PaintRollerIcon,
  ReceiptIcon,
  RulerIcon,
  SelectionAllIcon,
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
  acabados: PaintRollerIcon,
} as const;
