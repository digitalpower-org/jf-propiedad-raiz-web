import type { PropertyCard } from '@jf/shared-types';
import { useTranslations } from 'next-intl';
import type { ReactElement } from 'react';
import { SpecList } from './SpecList';
import { SPEC_ICONS } from './spec-icons';
import styles from './property-card-utils.module.css';
import { mensajeWhatsAppInmueble } from '@/lib/whatsapp-mensajes';
import { etiquetaCondicion } from '@/lib/catalog-filters';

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

/**
 * Operación seguida de la condición de la obra, si la tiene: «Venta · Obra gris» (AC1.7.12).
 * En un proyecto sobre planos la condición no se usa y no se muestra.
 */
export function etiquetaOperacion(
  property: Pick<PropertyCard, 'operacion' | 'condicion'>,
  locale: 'es' | 'en',
): string {
  const operacion = getOperacionLabel(property.operacion, locale);
  if (!property.condicion || property.operacion === 'PROYECTO_SOBRE_PLANOS') return operacion;
  return `${operacion} · ${etiquetaCondicion(property.condicion, locale)}`;
}

export function formatPrice(precio: number, locale: 'es' | 'en'): string {
  return new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(precio);
}

/** Siempre en español, con la nota de idioma si el visitante está en inglés (`whatsapp-mensajes.ts`). */
export function buildWhatsAppMessage(property: PropertyCard, locale: 'es' | 'en'): string {
  return mensajeWhatsAppInmueble(
    { codigo: property.codigo, tituloEs: property.titulo.es ?? '' },
    locale,
  );
}

const CARD_SPECS = [
  { key: 'areaConstruida', labelKey: 'builtArea', unit: ' m²' },
  { key: 'dormitorios', labelKey: 'bedrooms', unit: '' },
  { key: 'banos', labelKey: 'bathrooms', unit: '' },
  { key: 'estrato', labelKey: 'stratum', unit: '' },
] as const;

export function renderSpecs(
  property: PropertyCard,
  t: ReturnType<typeof useTranslations>,
): ReactElement {
  const specs = CARD_SPECS.flatMap(({ key, labelKey, unit }) => {
    const value = property[key];
    if (!value) return [];
    return [{ key, label: t(labelKey), value: `${value}${unit}`, icon: SPEC_ICONS[key] }];
  });

  return (
    <>
      <p className={styles.location}>
        {property.municipio ?? ''}, {property.departamento ?? ''}
      </p>
      <SpecList specs={specs} size="sm" />
    </>
  );
}
