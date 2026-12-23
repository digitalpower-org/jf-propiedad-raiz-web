// Aparte de `property-card-utils` a propósito: la barra lateral de la ficha es un componente de
// cliente y, desde allí, descargaría también los íconos y los filtros del catálogo (AC7.2.2).
export const operacionLabels = {
  es: { VENTA: 'Venta', ALQUILER: 'Alquiler', PROYECTO_SOBRE_PLANOS: 'Proyecto' },
  en: { VENTA: 'For Sale', ALQUILER: 'For Rent', PROYECTO_SOBRE_PLANOS: 'Off-Plan' },
} as const;

export function getOperacionLabel(operacion: string, locale: 'es' | 'en'): string {
  return (
    operacionLabels[locale as keyof typeof operacionLabels][
      operacion as keyof (typeof operacionLabels)[typeof locale]
    ] ?? operacion
  );
}
