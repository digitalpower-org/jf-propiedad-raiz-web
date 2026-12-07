'use client';
import { useSearchParams } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import type { Operacion } from '@jf/shared-types';
import styles from './Filters.module.css';
import campos from '@/components/ui/Campos.module.css';
import { CampoNumero } from '@/components/ui/CampoNumero';
import { DEPARTAMENTOS, municipiosDe } from '@/lib/consignment/locations';
import {
  AMENIDADES_CATALOGO,
  TIPOS_INMUEBLE_CATALOGO,
  leerAmenidades,
  leerFiltrosDeUrl,
  tieneErrores,
  validarFiltros,
  type PropertyFilters,
} from '@/lib/catalog-filters';

export type { PropertyFilters };

interface FiltersProps {
  readonly operacion: Operacion;
  readonly locale: 'es' | 'en';
  readonly initialFilters?: PropertyFilters;
}

/**
 * Panel de filtros del catálogo. La URL es la única fuente de verdad (AC2.2.2): «Buscar» solo
 * la escribe, y quien consume los filtros (CatalogClient) los lee de ella.
 */
export function Filters({ operacion: _operacion, locale, initialFilters }: FiltersProps) {
  const searchParams = useSearchParams();

  // Helper to parse searchParams into initial state
  const getInitialState = (params: URLSearchParams) => {
    const filtros = leerFiltrosDeUrl(params);
    return {
      tipo: filtros.tipo ?? '',
      departamento: filtros.departamento ?? '',
      municipio: filtros.municipio ?? '',
      precioMin: params.get('precioMin') || '',
      precioMax: params.get('precioMax') || '',
      dormitorios: filtros.dormitorios ?? '',
      banos: filtros.banos ?? '',
      areaMin: filtros.areaMin ?? '',
      areaLoteMin: filtros.areaLoteMin ?? '',
      estrato: filtros.estrato ?? '',
      parqueaderos: filtros.parqueaderos ?? '',
      amenidades: filtros.amenidades ?? '',
    };
  };

  const initialState = getInitialState(searchParams);

  // Merge URL params with initialFilters prop (prop takes precedence)
  const mergedTipo = initialFilters?.tipo ?? initialState.tipo;
  const mergedDepartamento = initialFilters?.departamento ?? initialState.departamento;
  const mergedMunicipio = initialFilters?.municipio ?? initialState.municipio;
  const mergedPrecioMin = initialFilters?.precioMin
    ? String(initialFilters.precioMin)
    : initialState.precioMin;
  const mergedPrecioMax = initialFilters?.precioMax
    ? String(initialFilters.precioMax)
    : initialState.precioMax;
  const mergedDormitorios = initialFilters?.dormitorios ?? initialState.dormitorios;
  const mergedBanos = initialFilters?.banos ?? initialState.banos;
  const mergedAreaMin = initialFilters?.areaMin ?? initialState.areaMin;
  const mergedEstrato = initialFilters?.estrato ?? initialState.estrato;
  const mergedAreaLoteMin = initialFilters?.areaLoteMin ?? initialState.areaLoteMin;
  const mergedParqueaderos = initialFilters?.parqueaderos ?? initialState.parqueaderos;
  const mergedAmenidades = initialFilters?.amenidades ?? initialState.amenidades;

  const [tipo, setTipo] = useState<string>(mergedTipo);
  const [departamento, setDepartamento] = useState<string>(mergedDepartamento);
  const [municipio, setMunicipio] = useState<string>(mergedMunicipio);
  const [precioMin, setPrecioMin] = useState<string>(mergedPrecioMin);
  const [precioMax, setPrecioMax] = useState<string>(mergedPrecioMax);
  const [dormitorios, setDormitorios] = useState<string>(mergedDormitorios);
  const [banos, setBanos] = useState<string>(mergedBanos);
  const [areaMin, setAreaMin] = useState<string>(mergedAreaMin);
  const [estrato, setEstrato] = useState<string>(mergedEstrato);
  const [areaLoteMin, setAreaLoteMin] = useState<string>(mergedAreaLoteMin);
  const [parqueaderos, setParqueaderos] = useState<string>(mergedParqueaderos);
  const [amenidades, setAmenidades] = useState<string[]>(leerAmenidades(mergedAmenidades));

  // Sync with URL changes (only after initial render)
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    const newState = getInitialState(params);
    setTipo(newState.tipo);
    setDepartamento(newState.departamento);
    setMunicipio(newState.municipio);
    setPrecioMin(newState.precioMin);
    setPrecioMax(newState.precioMax);
    setDormitorios(newState.dormitorios);
    setBanos(newState.banos);
    setAreaMin(newState.areaMin);
    setEstrato(newState.estrato);
    setAreaLoteMin(newState.areaLoteMin);
    setParqueaderos(newState.parqueaderos);
    setAmenidades(leerAmenidades(newState.amenidades));
  }, [searchParams]);

  // AC2.2.3: las combinaciones que el backend rechazaría se impiden antes de pedir.
  const errores = validarFiltros({
    departamento: departamento || undefined,
    municipio: municipio || undefined,
    precioMin: precioMin === '' ? undefined : Number(precioMin),
    precioMax: precioMax === '' ? undefined : Number(precioMax),
  });
  const hayErrores = tieneErrores(errores);

  // La URL se escribe con la History API y no con router.push: así no se vuelve a pedir la página
  // al servidor (AC2.2.5) y useSearchParams se actualiza igual.
  const updateUrl = () => {
    const params = new URLSearchParams();
    if (tipo) params.set('tipo', tipo);
    if (departamento) params.set('departamento', departamento);
    if (municipio) params.set('municipio', municipio);
    if (precioMin) params.set('precioMin', precioMin);
    if (precioMax) params.set('precioMax', precioMax);
    if (dormitorios) params.set('dormitorios', dormitorios);
    if (banos) params.set('banos', banos);
    if (areaMin) params.set('areaMin', areaMin);
    if (estrato) params.set('estrato', estrato);
    if (areaLoteMin) params.set('areaLoteMin', areaLoteMin);
    if (parqueaderos) params.set('parqueaderos', parqueaderos);
    // Orden del catálogo: las mismas amenidades dan siempre la misma URL.
    const amenidadesUrl = leerAmenidades(amenidades.join(',')).join(',');
    if (amenidadesUrl) params.set('amenidades', amenidadesUrl);

    const currentPath = window.location.pathname;
    const newUrl = params.toString() ? `${currentPath}?${params.toString()}` : currentPath;
    window.history.pushState(null, '', newUrl);
  };

  const handleClear = () => {
    setTipo('');
    setDepartamento('');
    setMunicipio('');
    setPrecioMin('');
    setPrecioMax('');
    setDormitorios('');
    setBanos('');
    setAreaMin('');
    setEstrato('');
    setAreaLoteMin('');
    setParqueaderos('');
    setAmenidades([]);
    window.history.pushState(null, '', window.location.pathname);
  };

  const hasActiveFilters =
    tipo ||
    departamento ||
    municipio ||
    precioMin ||
    precioMax ||
    dormitorios ||
    banos ||
    areaMin ||
    estrato ||
    areaLoteMin ||
    parqueaderos ||
    amenidades.length > 0;

  const t = {
    es: {
      title: 'Filtros',
      tipo: 'Tipo de inmueble',
      departamento: 'Departamento',
      municipio: 'Municipio',
      precio: 'Rango de precio (COP)',
      min: 'Mín',
      max: 'Máx',
      dormitorios: 'Dormitorios mín.',
      banos: 'Baños mín.',
      area: 'Área construida mín. (m²)',
      areaLote: 'Área de lote mín. (m²)',
      estrato: 'Estrato',
      parqueaderos: 'Parqueaderos mín.',
      amenidades: 'Amenidades',
      aplicar: 'Buscar',
      limpiar: 'Limpiar',
      clearAll: 'Limpiar todos',
      errUbicacion: 'Elige también el municipio.',
      errPrecioRango: 'El precio mínimo no puede ser mayor que el máximo.',
      errPrecioFormato: 'Escribe precios enteros, sin signo ni decimales.',
    },
    en: {
      title: 'Filters',
      tipo: 'Property Type',
      departamento: 'Department',
      municipio: 'Municipality',
      precio: 'Price Range (COP)',
      min: 'Min',
      max: 'Max',
      dormitorios: 'Min Bedrooms',
      banos: 'Min Bathrooms',
      area: 'Min Built Area (m²)',
      areaLote: 'Min Lot Area (m²)',
      estrato: 'Stratum',
      parqueaderos: 'Min Parking Spaces',
      amenidades: 'Amenities',
      aplicar: 'Search',
      limpiar: 'Clear',
      clearAll: 'Clear All',
      errUbicacion: 'Please choose a municipality too.',
      errPrecioRango: 'The minimum price cannot be greater than the maximum.',
      errPrecioFormato: 'Enter whole prices, without sign or decimals.',
    },
  }[locale];

  const separador = locale === 'es' ? '.' : ',';
  const municipioOptions = municipiosDe(departamento);
  const errorUbicacion = errores.ubicacion && departamento ? t.errUbicacion : null;
  const errorPrecio =
    errores.precio === null
      ? null
      : errores.precio === 'rango'
        ? t.errPrecioRango
        : t.errPrecioFormato;

  /** Campo numérico con su etiqueta visible; el placeholder repite la etiqueta como antes. */
  const numero = (
    id: string,
    etiqueta: string,
    valor: string,
    cambiar: (v: string) => void,
    maxDigitos: number,
  ) => (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {etiqueta}
      </label>
      <CampoNumero
        id={id}
        placeholder={etiqueta}
        value={valor}
        onValueChange={cambiar}
        maxDigitos={maxDigitos}
      />
    </div>
  );

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t.title}</h2>
        {hasActiveFilters && (
          <button type="button" onClick={handleClear} className={campos.botonSutil}>
            {t.clearAll}
          </button>
        )}
      </div>

      <div className={styles.grid}>
        {/* Tipo de inmueble (un solo valor, D28) */}
        <div className={styles.field}>
          <label htmlFor="filtro-tipo" className={styles.label}>
            {t.tipo}
          </label>
          <select
            id="filtro-tipo"
            className={`${campos.campo} ${campos.selector}`}
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
          >
            <option value="">{t.tipo}</option>
            {TIPOS_INMUEBLE_CATALOGO.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label[locale]}
              </option>
            ))}
          </select>
        </div>

        {/* Ubicación - Departamento */}
        <div className={styles.field}>
          <label htmlFor="filtro-departamento" className={styles.label}>
            {t.departamento}
          </label>
          <select
            id="filtro-departamento"
            className={`${campos.campo} ${campos.selector}`}
            value={departamento}
            onChange={(e) => {
              setDepartamento(e.target.value);
              setMunicipio('');
            }}
          >
            <option value="">{t.departamento}</option>
            {DEPARTAMENTOS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        {/* Ubicación - Municipio */}
        <div className={styles.field}>
          <label htmlFor="filtro-municipio" className={styles.label}>
            {t.municipio}
          </label>
          <select
            id="filtro-municipio"
            className={`${campos.campo} ${campos.selector}`}
            value={municipio}
            onChange={(e) => setMunicipio(e.target.value)}
            disabled={!departamento}
            aria-invalid={errorUbicacion ? true : undefined}
            aria-describedby={errorUbicacion ? 'filtro-municipio-error' : undefined}
          >
            <option value="">{t.municipio}</option>
            {municipioOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          {errorUbicacion && (
            <p id="filtro-municipio-error" className={campos.error} role="alert">
              {errorUbicacion}
            </p>
          )}
        </div>

        {/* Precio */}
        <fieldset className={`${styles.field} ${styles.fieldset}`}>
          <legend className={styles.label}>{t.precio}</legend>
          <div className={styles.priceGrid}>
            <CampoNumero
              aria-label={`${t.precio}: ${t.min}`}
              placeholder={t.min}
              value={precioMin}
              onValueChange={setPrecioMin}
              separadorMiles={separador}
              aria-invalid={errorPrecio ? true : undefined}
            />
            <CampoNumero
              aria-label={`${t.precio}: ${t.max}`}
              placeholder={t.max}
              value={precioMax}
              onValueChange={setPrecioMax}
              separadorMiles={separador}
              aria-invalid={errorPrecio ? true : undefined}
            />
          </div>
          {errorPrecio && (
            <p className={campos.error} role="alert">
              {errorPrecio}
            </p>
          )}
        </fieldset>

        {numero('filtro-dormitorios', t.dormitorios, dormitorios, setDormitorios, 2)}
        {numero('filtro-banos', t.banos, banos, setBanos, 2)}
        {numero('filtro-area', t.area, areaMin, setAreaMin, 6)}
        {/* Estrato: un solo dígito entre 1 y 6. */}
        {numero(
          'filtro-estrato',
          t.estrato,
          estrato,
          (v) => setEstrato(v.replace(/[^1-6]/g, '')),
          1,
        )}
        {numero('filtro-area-lote', t.areaLote, areaLoteMin, setAreaLoteMin, 7)}
        {numero('filtro-parqueaderos', t.parqueaderos, parqueaderos, setParqueaderos, 2)}

        {/* Amenidades: la tarjeta debe tenerlas todas */}
        <fieldset className={`${styles.field} ${styles.fieldset}`}>
          <legend className={styles.label}>{t.amenidades}</legend>
          <div className={campos.chips}>
            {AMENIDADES_CATALOGO.map((amenidad) => (
              <label key={amenidad.value} className={campos.chip}>
                <input
                  type="checkbox"
                  value={amenidad.value}
                  checked={amenidades.includes(amenidad.value)}
                  onChange={(e) =>
                    setAmenidades((actuales) =>
                      e.target.checked
                        ? [...actuales, amenidad.value]
                        : actuales.filter((a) => a !== amenidad.value),
                    )
                  }
                />
                {amenidad.label[locale]}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className={styles.actions}>
        <button type="button" onClick={handleClear} className={campos.botonSutil}>
          {t.limpiar}
        </button>
        <button type="button" onClick={updateUrl} disabled={hayErrores} className={campos.boton}>
          {t.aplicar}
        </button>
      </div>
    </div>
  );
}
