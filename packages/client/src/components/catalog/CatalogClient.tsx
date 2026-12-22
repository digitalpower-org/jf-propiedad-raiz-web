'use client';
import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import styles from './CatalogClient.module.css';
import { PropertyGrid } from '@/components/catalog/PropertyGrid';
import {
  condicionesDe,
  filtrosParaApi,
  leerFiltrosDeUrl,
  leerFiltrosFrontend,
} from '@/lib/catalog-filters';

/**
 * Los filtros (Mantine, ~85 KB de JS comprimido) se piden después de hidratar, no con la página:
 * en el modelo de Lighthouse el título del listado esperaba a que bajara ese JS (PERFORMANCE.md
 * §10.6). Mientras llegan, un espacio del mismo alto evita que la grilla salte (CLS 0).
 */
const cargarFiltros = () => import('@/components/catalog/Filters').then((m) => m.Filters);
// Mismo componente y mismo chunk; solo cambia el alto reservado: venta y alquiler llevan además el
// selector de condición, proyectos no (AC1.7.12).
const FiltrosConCondicion = dynamic(cargarFiltros, {
  ssr: false,
  loading: () => <div className={styles.reservaFiltrosConCondicion} aria-hidden="true" />,
});
const FiltrosSinCondicion = dynamic(cargarFiltros, {
  ssr: false,
  loading: () => <div className={styles.reservaFiltros} aria-hidden="true" />,
});

interface CatalogClientProps {
  readonly operacion: 'VENTA' | 'ALQUILER' | 'PROYECTO_SOBRE_PLANOS';
  readonly locale: 'es' | 'en';
}

export function CatalogClient({ operacion, locale }: CatalogClientProps) {
  const searchParams = useSearchParams();

  // La URL es la única fuente de verdad (AC2.2.2): los filtros se derivan de ella.
  const filtros = useMemo(
    () => leerFiltrosDeUrl(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );
  const filtrosApi = useMemo(() => filtrosParaApi(filtros), [filtros]);
  // Condición, dormitorios, baños, área y estrato se filtran en el navegador, nunca en la API (D9).
  // Una condición que no cabe en la operación (obra gris en alquiler, por un enlace viejo) se ignora.
  const filtrosFrontend = useMemo(() => {
    const condicionValida = condicionesDe(operacion).some((c) => c.value === filtros.condicion);
    return leerFiltrosFrontend({
      ...filtros,
      condicion: condicionValida ? filtros.condicion : undefined,
    });
  }, [filtros, operacion]);

  return (
    <div className={styles.catalogo}>
      {condicionesDe(operacion).length > 0 ? (
        <FiltrosConCondicion operacion={operacion} locale={locale} />
      ) : (
        <FiltrosSinCondicion operacion={operacion} locale={locale} />
      )}

      <main className={styles.resultados}>
        <PropertyGrid
          operacion={operacion}
          locale={locale}
          filters={filtrosApi}
          frontendFilters={filtrosFrontend}
        />
      </main>
    </div>
  );
}
