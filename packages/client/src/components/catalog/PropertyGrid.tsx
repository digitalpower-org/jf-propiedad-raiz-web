'use client';
import React from 'react';
import { useTranslations } from 'next-intl';
import { PropertyCardComponent } from './PropertyCard';
import type { PropertyListParams } from '@/lib/api-catalog';
import type { IHttpClient } from '@/lib/http-client.types';
import {
  filtrarEnNavegador,
  hayFiltrosFrontend,
  type FiltrosFrontend,
} from '@/lib/catalog-filters';
import {
  buildQueryParams,
  useInfiniteScroll,
  usePropertiesQuery,
  renderEndOfList,
  renderEmpty,
  renderError,
  renderLoadMore,
  renderReserva,
  renderSkeletons,
} from './property-grid-hooks';
import { useCargarTodo } from './useCargarTodo';
import { useRetraso } from './useRetraso';
import { useBarraProgreso } from './useBarraProgreso';
import { resumirFiltros, urlWhatsAppSinResultados } from '@/lib/catalog-resumen';
import { buildWhatsAppUrl, getWhatsAppNumber } from '@/lib/whatsapp';

import styles from './PropertyGrid.module.css';

interface PropertyGridProps {
  readonly operacion: 'VENTA' | 'ALQUILER' | 'PROYECTO_SOBRE_PLANOS';
  readonly locale: 'es' | 'en';
  readonly filters?: Partial<PropertyListParams>;
  /** Filtros que se aplican en el navegador sobre lo ya cargado (D9, AC2.2.5). */
  readonly frontendFilters?: FiltrosFrontend | undefined;
  readonly httpClient?: IHttpClient;
}

export function PropertyGrid({
  operacion,
  locale,
  filters,
  frontendFilters,
  httpClient,
}: PropertyGridProps) {
  const t = useTranslations('common');

  // Highlighted-query params
  const featuredParams = buildQueryParams(operacion, true, undefined, filters);
  const {
    data: featuredData,
    hasNextPage: hasFeaturedNextPage,
    isLoading: isLoadingFeatured,
    isPlaceholderData: filtroPendiente,
    isError: isFeaturedError,
    refetch: refetchFeatured,
  } = usePropertiesQuery(featuredParams, httpClient);

  const featuredItems = React.useMemo(() => {
    if (!featuredData) return [];
    return featuredData.pages.flatMap((page) => (page.success ? page.data.items : []));
  }, [featuredData]);

  // La consulta activa son las destacadas mientras no estén agotadas. Se deriva (no es estado)
  // para que al cambiar de filtro se recalcule con las destacadas del filtro nuevo.
  const showDestacadas = isLoadingFeatured || filtroPendiente || hasFeaturedNextPage;

  // Active-query params (destacadas or not)
  const activeParams = buildQueryParams(operacion, showDestacadas, undefined, filters);
  const activa = usePropertiesQuery(activeParams, httpClient);
  const { fetchNextPage, hasNextPage, isFetchingNextPage, isError } = activa;
  // AC2.2.4: los datos del filtro anterior se ven (atenuados) hasta que responden las destacadas
  // nuevas. Después, el relleno de la consulta activa se ignora para no mezclar filtros.
  const data = activa.isPlaceholderData && !filtroPendiente ? undefined : activa.data;
  const cargando = activa.isLoading || activa.isPlaceholderData;

  const allItems = React.useMemo(() => {
    if (!data) return featuredItems;
    const fetchedItems = data.pages.flatMap((page) => (page.success ? page.data.items : []));
    const existingIds = new Set(featuredItems.map((p) => p.id));
    const newItems = fetchedItems.filter((p) => !existingIds.has(p.id));
    return [...featuredItems, ...newItems];
  }, [data, featuredItems]);

  // Filtros de frontend (AC2.2.5): se aplican en caliente sobre lo cargado, sin pedir nada.
  const filtrosActivos = frontendFilters !== undefined && hayFiltrosFrontend(frontendFilters);
  const visibleItems = React.useMemo(
    () =>
      frontendFilters && filtrosActivos ? filtrarEnNavegador(allItems, frontendFilters) : allItems,
    [allItems, frontendFilters, filtrosActivos],
  );

  // Next-page fetch error: data exists (initial load succeeded) but latest fetch failed
  const isNextPageError = data !== undefined && isError;

  // Quedan páginas por cargar (o la consulta activa aún no ha respondido).
  const pendiente = cargando || hasNextPage || isFetchingNextPage;

  useBarraProgreso(filtroPendiente);

  const { ref } = useInfiniteScroll(
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    isNextPageError,
  );
  // AC2.2.6: con un filtro de frontend activo se cargan solas las páginas restantes.
  useCargarTodo(filtrosActivos, hasNextPage, isFetchingNextPage, fetchNextPage, isNextPageError);

  // AC2.2.10: enlace de WhatsApp con un resumen de los filtros activos (sin número: sin botón).
  // El resumen va en español aunque el visitante esté en inglés: lo lee JF.
  const urlWhatsApp = React.useMemo(() => {
    const resumen = resumirFiltros(filters ?? {}, frontendFilters ?? {}, 'es');
    return urlWhatsAppSinResultados(getWhatsAppNumber(), resumen, locale, buildWhatsAppUrl);
  }, [filters, frontendFilters, locale]);

  // AC2.2.9: el skeleton solo aparece si la espera supera ~200 ms; antes se reserva el hueco.
  const esperando =
    (cargando && allItems.length === 0) ||
    (!(isError && !data) &&
      visibleItems.length === 0 &&
      filtrosActivos &&
      pendiente &&
      !isNextPageError);
  const mostrarEsqueleto = useRetraso(esperando);

  if (cargando && allItems.length === 0) {
    return mostrarEsqueleto ? renderSkeletons() : renderReserva();
  }

  // Reintenta solo las consultas que fallaron (destacadas, la activa o ambas).
  const reintentar = () => {
    if (isFeaturedError) void refetchFeatured();
    if (isError) void activa.refetch();
  };

  // Initial load error (no data yet)
  if (isError && !data) {
    return renderError(t, reintentar);
  }

  // Si fallaron las destacadas y no hay nada que mostrar, es un error, no «sin resultados».
  if (visibleItems.length === 0 && isFeaturedError && !featuredData) {
    return renderError(t, reintentar);
  }

  if (visibleItems.length === 0) {
    // Sin coincidencias aún, pero faltan páginas: no se declara vacío hasta haber cargado todo.
    if (filtrosActivos && pendiente && !isNextPageError) {
      return mostrarEsqueleto ? renderSkeletons() : renderReserva();
    }
    return renderEmpty(t, urlWhatsApp);
  }

  return (
    <>
      {filtrosActivos && !pendiente && (
        <p className={styles.resultCount} data-testid="result-count" aria-live="polite">
          {t('resultsCount', { count: visibleItems.length })}
        </p>
      )}

      <div className={styles.grid} data-testid="property-grid" aria-busy={filtroPendiente}>
        {visibleItems.map((property) => (
          <PropertyCardComponent key={property.id} property={property} locale={locale} />
        ))}
      </div>

      {renderLoadMore(hasNextPage, isFetchingNextPage, fetchNextPage, t, ref, isNextPageError)}

      {!pendiente && visibleItems.length > 0 && renderEndOfList(t)}
    </>
  );
}
