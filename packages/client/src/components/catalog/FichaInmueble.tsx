import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { MapPinIcon } from '@phosphor-icons/react/ssr';
import type { Panorama, PropertyDetail } from '@jf/shared-types';
import { etiquetaOperacion } from './property-card-utils';
import { PropertyGallery } from './PropertyGallery';
import { PropertyStickySidebar } from './PropertyStickySidebar';
import { PropertySpecs } from './PropertySpecs';
import { PropertyPOIs } from './PropertyPOIs';
import { VideoFacade } from './VideoFacade';
import { PanoramaViewer } from './PanoramaViewer';
import styles from './FichaInmueble.module.css';
import { pickTranslatable } from '@/lib/translatable';

interface FichaInmuebleProps {
  readonly property: PropertyDetail;
  readonly locale: 'es' | 'en';
  /** Títulos de los videos en YouTube; solo la página pública los consulta. */
  readonly titulosVideos?: readonly (string | null)[];
  /** Al final del artículo (p. ej. el cambio de idioma de la ficha pública). */
  readonly children?: ReactNode;
}

/**
 * Cuerpo de la ficha pública (US2.4): encabezado, galería, barra lateral, descripción, puntos de
 * interés, videos, panorámicas y datos del proyecto. Lo usan la página pública y la vista previa
 * del editor (AC4.1.9), que así muestra exactamente lo mismo.
 */
export function FichaInmueble({ property, locale, titulosVideos, children }: FichaInmuebleProps) {
  const t = useTranslations('property');

  const titulo = pickTranslatable(property.titulo, locale);
  // La descripción es opcional en el contrato (openapi): un inmueble puede no tenerla.
  const descripcion = pickTranslatable(property.descripcion, locale);
  const videos = property.videos ? property.videos.filter((v): v is string => v !== undefined) : [];
  const panoramas = property.panoramas
    ? property.panoramas.filter((p): p is Panorama => p !== undefined)
    : [];
  const fotos = property.fotos ?? [];
  // Todos los datos del proyecto son opcionales en el editor: solo se muestran los que existen.
  const proyecto = property.operacion === 'PROYECTO_SOBRE_PLANOS' ? property.proyecto : undefined;
  const datosProyecto = [
    { etiqueta: t('projectStage'), valor: pickTranslatable(proyecto?.etapa, locale) },
    { etiqueta: t('projectDelivery'), valor: proyecto?.fechaEntregaEstimada ?? '' },
    { etiqueta: t('projectUnits'), valor: proyecto?.unidadesDisponibles?.toString() ?? '' },
  ].filter(({ valor }) => valor !== '');
  const puntosInteres = property.puntosInteres ?? [];

  return (
    <article className={styles.article}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <span className={styles.operationTag}>{etiquetaOperacion(property, locale)}</span>
          <span className={styles.code}>{property.codigo}</span>
        </div>
        <h1 className={styles.title}>{titulo}</h1>
        <p className={styles.location}>
          <MapPinIcon className={styles.locationIcon} aria-hidden="true" />
          {property.municipio}, {property.departamento}
        </p>
      </header>

      <div className={styles.grid}>
        <div className={styles.galleryColumn}>
          <PropertyGallery fotos={fotos} titulo={titulo} locale={locale} />
        </div>

        <aside className={styles.sidebarColumn}>
          <PropertyStickySidebar property={property} locale={locale} />
          <PropertySpecs property={property} locale={locale} />
        </aside>
      </div>

      {descripcion && (
        <section className={styles.descriptionSection} aria-labelledby="description-title">
          <h2 id="description-title" className={styles.sectionTitle}>
            {t('descriptionTitle')}
          </h2>
          <div className={styles.descriptionText}>{descripcion}</div>
        </section>
      )}

      <PropertyPOIs puntosInteres={puntosInteres} locale={locale} />
      <VideoFacade videos={videos} locale={locale} titulos={titulosVideos} />
      <PanoramaViewer panoramas={panoramas} locale={locale} />

      {datosProyecto.length > 0 && (
        <section className={styles.projectSection} aria-labelledby="project-title">
          <h2 id="project-title" className={styles.sectionTitle}>
            {t('projectTitle')}
          </h2>
          <dl className={styles.projectDetails}>
            {datosProyecto.map(({ etiqueta, valor }) => (
              <div key={etiqueta}>
                <dt>{etiqueta}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {children}
    </article>
  );
}
