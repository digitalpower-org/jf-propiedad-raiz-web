'use client';
import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import styles from './CatalogClient.module.css';
import { PropertyGrid } from '@/components/catalog/PropertyGrid';
import { filtrosParaApi, leerFiltrosDeUrl, leerFiltrosFrontend } from '@/lib/catalog-filters';

/**
 * Los filtros (Mantine, ~85 KB de JS comprimido) se piden después de hidratar, no con la página:
 * en el modelo de Lighthouse el título del listado esperaba a que bajara ese JS (PERFORMANCE.md
 * §10.6). Mientras llegan, un espacio del mismo alto evita que la grilla salte (CLS 0).
 */
const Filters = dynamic(() => import('@/components/catalog/Filters').then((m) => m.Filters), {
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
  // Dormitorios, baños, área y estrato se filtran en el navegador, nunca en la API (D9).
  const filtrosFrontend = useMemo(() => leerFiltrosFrontend(filtros), [filtros]);

  return (
    <div className={styles.catalogo}>
      <Filters operacion={operacion} locale={locale} />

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
