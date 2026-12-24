// Sin 'use client': solo pinta. En la ficha pública se renderiza en el servidor y sus íconos de
// Phosphor llegan como SVG en el HTML, sin JS en el navegador (LCP de la ficha, AC7.2.1).
import { useTranslations } from 'next-intl';
import { MapPinIcon } from '@phosphor-icons/react/ssr';
import type { PropertyDetail } from '@jf/shared-types';
import { AMENIDADES_CATALOGO, leerAmenidades } from '@/lib/catalog-filters';
import { pickTranslatable } from '@/lib/translatable';
import { SpecList, type Spec } from './SpecList';
import { SPEC_ICONS } from './spec-icons';
import styles from './PropertySpecs.module.css';

const specItems = [
  { key: 'areaConstruida', labelKey: 'builtArea' },
  { key: 'areaLote', labelKey: 'lotArea' },
  { key: 'dormitorios', labelKey: 'bedrooms' },
  { key: 'banos', labelKey: 'bathrooms' },
  { key: 'parqueaderos', labelKey: 'parking' },
  { key: 'deposito', labelKey: 'storage' },
  { key: 'estrato', labelKey: 'stratum' },
  { key: 'antiguedad', labelKey: 'age' },
  { key: 'administracion', labelKey: 'adminFee' },
  { key: 'predial', labelKey: 'propertyTax' },
] as const;

const UNIDADES: Partial<Record<string, Record<'es' | 'en', string>>> = {
  areaConstruida: { es: 'm²', en: 'm²' },
  areaLote: { es: 'm²', en: 'm²' },
};

/** `antiguedad` suele traer el año de construcción; un número pequeño ya son años. */
function formatAge(locale: 'es' | 'en', value: string): string {
  const numero = Number(value);
  const actual = new Date().getFullYear();
  if (!Number.isInteger(numero) || numero < 0 || numero > actual) return value;

  const anios = numero >= 1900 ? actual - numero : numero;
  if (anios === 0) return locale === 'es' ? 'Menos de 1 año' : 'Less than 1 year';
  const unidad = locale === 'es' ? ['año', 'años'] : ['year', 'years'];
  return `${anios} ${unidad[anios === 1 ? 0 : 1]}`;
}

function formatValue(
  locale: 'es' | 'en',
  value: string | number | undefined,
  key: string,
): string | null {
  if (value === undefined || value === null || value === '') return null;

  if (key === 'antiguedad') return formatAge(locale, value.toString());

  if (key === 'administracion' || key === 'predial') {
    const num = Number(value.toString().replace(/\./g, ''));
    if (isNaN(num)) return value.toString();
    return new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(num);
  }

  if (typeof value === 'number') {
    return new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US').format(value);
  }

  return value.toString();
}

interface PropertySpecsProps {
  readonly property: PropertyDetail;
  readonly locale: 'es' | 'en';
}

export function PropertySpecs({ property, locale }: PropertySpecsProps) {
  const t = useTranslations('property');

  const specs: Spec[] = specItems.flatMap(({ key, labelKey }) => {
    const rawValue = property[key as keyof PropertyDetail] as string | number | undefined;
    const formatted = formatValue(locale, rawValue, key);
    if (formatted === null) return [];

    const unit = UNIDADES[key]?.[locale];
    return [
      {
        key,
        label: t(labelKey),
        value: unit ? `${formatted} ${unit}` : formatted,
        icon: SPEC_ICONS[key],
      },
    ];
  });

  const amenidades = leerAmenidades(property.amenidades?.join(','));
  if (amenidades.length > 0) {
    specs.push({
      key: 'amenidades',
      label: t('amenities'),
      value: AMENIDADES_CATALOGO.filter((a) => amenidades.includes(a.value))
        .map((a) => a.label[locale])
        .join(', '),
      icon: SPEC_ICONS.amenidades,
      wide: true,
    });
  }

  const acabados = pickTranslatable(property.acabados, locale);
  if (acabados) {
    specs.push({
      key: 'acabados',
      label: t('finishes'),
      value: acabados,
      icon: SPEC_ICONS.acabados,
      wide: true,
    });
  }

  return (
    <section className={styles.section} aria-label={t('features')}>
      {property.enlaceMapa && (
        <a
          href={property.enlaceMapa}
          className={styles.mapa}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${t('viewOnMap')} (Google Maps)`}
        >
          <span>{t('viewOnMap')}</span>
          <span className={styles.pin}>
            <MapPinIcon aria-hidden="true" />
          </span>
        </a>
      )}
      <SpecList specs={specs} />
    </section>
  );
}
