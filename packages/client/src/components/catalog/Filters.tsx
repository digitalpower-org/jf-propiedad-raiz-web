'use client';
import { useSearchParams } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { Select, NumberInput, Button, Chip, Group, Text, Grid, Divider } from '@mantine/core';
import type { Operacion } from '@jf/shared-types';
import styles from './Filters.module.css';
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

const comoTexto = (valor: string | number | bigint): string => (valor === '' ? '' : String(valor));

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

  const separadores =
    locale === 'es'
      ? { thousandSeparator: '.', decimalSeparator: ',' }
      : { thousandSeparator: ',', decimalSeparator: '.' };

  const municipioOptions = municipiosDe(departamento);
  const tipoOptions = TIPOS_INMUEBLE_CATALOGO.map((opt) => ({
    value: opt.value,
    label: opt.label[locale],
  }));

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t.title}</h2>
        {hasActiveFilters && (
          <Button
            variant="subtle"
            color="gray"
            size="sm"
            onClick={handleClear}
            className={styles.clearAllBtn}
          >
            {t.clearAll}
          </Button>
        )}
      </div>

      <Grid className={styles.grid}>
        {/* Tipo de inmueble (un solo valor, D28) */}
        <div className={`${styles.field} ${styles.fieldSpan2}`}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.tipo}
          </Text>
          <Select
            placeholder={t.tipo}
            value={tipo || null}
            onChange={(value) => setTipo(value || '')}
            data={tipoOptions}
            size="sm"
            clearable
          />
        </div>

        {/* Ubicación - Departamento */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.departamento}
          </Text>
          <Select
            placeholder={t.departamento}
            value={departamento || null}
            onChange={(value) => {
              setDepartamento(value || '');
              setMunicipio('');
            }}
            data={[...DEPARTAMENTOS]}
            size="sm"
            clearable
          />
        </div>

        {/* Ubicación - Municipio */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.municipio}
          </Text>
          <Select
            placeholder={t.municipio}
            value={municipio || null}
            onChange={(value) => setMunicipio(value || '')}
            data={[...municipioOptions]}
            size="sm"
            clearable
            disabled={!departamento}
            error={errores.ubicacion && departamento ? t.errUbicacion : undefined}
          />
        </div>

        {/* Precio */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.precio}
          </Text>
          <Grid gap={2} className={styles.priceGrid}>
            <NumberInput
              placeholder={t.min}
              value={precioMin}
              onChange={(valor) => setPrecioMin(comoTexto(valor))}
              size="sm"
              hideControls
              allowDecimal={false}
              allowNegative={false}
              {...separadores}
              error={errores.precio !== null}
            />
            <NumberInput
              placeholder={t.max}
              value={precioMax}
              onChange={(valor) => setPrecioMax(comoTexto(valor))}
              size="sm"
              hideControls
              allowDecimal={false}
              allowNegative={false}
              {...separadores}
              error={errores.precio !== null}
            />
          </Grid>
          {errores.precio !== null && (
            <Text size="xs" c="red" role="alert">
              {errores.precio === 'rango' ? t.errPrecioRango : t.errPrecioFormato}
            </Text>
          )}
        </div>

        {/* Dormitorios */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.dormitorios}
          </Text>
          <NumberInput
            placeholder={t.dormitorios}
            value={dormitorios}
            onChange={(valor) => setDormitorios(comoTexto(valor))}
            size="sm"
            hideControls
            allowDecimal={false}
            allowNegative={false}
            min={1}
            max={20}
          />
        </div>

        {/* Baños */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.banos}
          </Text>
          <NumberInput
            placeholder={t.banos}
            value={banos}
            onChange={(valor) => setBanos(comoTexto(valor))}
            size="sm"
            hideControls
            allowDecimal={false}
            allowNegative={false}
            min={1}
            max={20}
          />
        </div>

        {/* Área mínima */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.area}
          </Text>
          <NumberInput
            placeholder={t.area}
            value={areaMin}
            onChange={(valor) => setAreaMin(comoTexto(valor))}
            size="sm"
            hideControls
            allowDecimal={false}
            allowNegative={false}
          />
        </div>

        {/* Estrato */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.estrato}
          </Text>
          <NumberInput
            placeholder={t.estrato}
            value={estrato}
            onChange={(valor) => setEstrato(comoTexto(valor))}
            size="sm"
            hideControls
            allowDecimal={false}
            allowNegative={false}
            min={1}
            max={6}
            clampBehavior="strict"
          />
        </div>

        {/* Área de lote mínima */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.areaLote}
          </Text>
          <NumberInput
            placeholder={t.areaLote}
            value={areaLoteMin}
            onChange={(valor) => setAreaLoteMin(comoTexto(valor))}
            size="sm"
            hideControls
            allowDecimal={false}
            allowNegative={false}
          />
        </div>

        {/* Parqueaderos */}
        <div className={styles.field}>
          <Text size="sm" fw={500} c="dimmed" className={styles.label}>
            {t.parqueaderos}
          </Text>
          <NumberInput
            placeholder={t.parqueaderos}
            value={parqueaderos}
            onChange={(valor) => setParqueaderos(comoTexto(valor))}
            size="sm"
            hideControls
            allowDecimal={false}
            allowNegative={false}
            min={1}
            max={20}
          />
        </div>

        {/* Amenidades: la tarjeta debe tenerlas todas */}
        <div
          className={`${styles.field} ${styles.fieldSpan2}`}
          role="group"
          aria-label={t.amenidades}
        >
          <Text size="sm" fw={500} c="dimmed" className={styles.label} aria-hidden>
            {t.amenidades}
          </Text>
          <Chip.Group multiple value={amenidades} onChange={setAmenidades}>
            <Group gap="xs">
              {AMENIDADES_CATALOGO.map((amenidad) => (
                <Chip key={amenidad.value} value={amenidad.value} size="sm">
                  {amenidad.label[locale]}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
        </div>
      </Grid>

      <Divider my="md" />

      <Group justify="flex-end" gap={2} className={styles.actions}>
        <Button variant="subtle" color="gray" onClick={handleClear} size="sm">
          {t.limpiar}
        </Button>
        <Button onClick={updateUrl} size="sm" disabled={hayErrores}>
          {t.aplicar}
        </Button>
      </Group>
    </div>
  );
}
