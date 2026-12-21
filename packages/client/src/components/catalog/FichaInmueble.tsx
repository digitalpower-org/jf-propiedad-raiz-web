import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { MapPinIcon } from '@phosphor-icons/react/ssr';
import type { Panorama, PropertyDetail } from '@jf/shared-types';
import { getOperacionLabel } from './property-card-utils';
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

  const titulo = property.titulo[locale] ?? property.titulo.es ?? '';
  // La descripción es opcional en el contrato (openapi): un inmueble puede no tenerla.
  const descripcion = pickTranslatable(property.descripcion, locale);
  const videos = property.videos ? property.videos.filter((v): v is string => v !== undefined) : [];
  const panoramas = property.panoramas
    ? property.panoramas.filter((p): p is Panorama => p !== undefined)
    : [];
  const fotos = property.fotos ?? [];
  const puntosInteres = property.puntosInteres ?? [];

  return (
    <article className={styles.article}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <span className={styles.operationTag}>
            {getOperacionLabel(property.operacion, locale)}
          </span>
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
          <PropertyGallery
            fotos={fotos}
            videos={videos}
            panoramas={panoramas}
            titulo={titulo}
            locale={locale}
          />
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

      {property.operacion === 'PROYECTO_SOBRE_PLANOS' && property.proyecto && (
        <section className={styles.projectSection} aria-labelledby="project-title">
          <h2 id="project-title" className={styles.sectionTitle}>
            {t('projectTitle')}
          </h2>
          <dl className={styles.projectDetails}>
            <div>
              <dt>{t('projectStage')}</dt>
              <dd>{property.proyecto.etapa[locale] ?? property.proyecto.etapa.es}</dd>
            </div>
            {property.proyecto.fechaEntregaEstimada && (
              <div>
                <dt>{t('projectDelivery')}</dt>
                <dd>{property.proyecto.fechaEntregaEstimada}</dd>
              </div>
            )}
            {property.proyecto.unidadesDisponibles && (
              <div>
                <dt>{t('projectUnits')}</dt>
                <dd>{property.proyecto.unidadesDisponibles}</dd>
              </div>
            )}
          </dl>
        </section>
      )}
      {children}
    </article>
  );
}
