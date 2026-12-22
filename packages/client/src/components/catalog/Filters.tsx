'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Cascader,
  Collapse,
  MultiSelect,
  NumberInput,
  RangeSlider,
  Select,
  type CascaderOption,
} from '@mantine/core';
import type { Operacion } from '@jf/shared-types';
import styles from './Filters.module.css';
import { FiltrosMantine } from './FiltrosMantine';
import { DEPARTAMENTOS, municipiosDe } from '@/lib/consignment/locations';
import {
  AMENIDADES_CATALOGO,
  RANGO_PRECIO,
  TIPOS_INMUEBLE_CATALOGO,
  condicionesDe,
  leerAmenidades,
  leerFiltrosDeUrl,
  precioCorto,
  tieneErrores,
  validarFiltros,
  type PropertyFilters,
} from '@/lib/catalog-filters';

export type { PropertyFilters };

type OperacionCatalogo = Extract<Operacion, 'VENTA' | 'ALQUILER' | 'PROYECTO_SOBRE_PLANOS'>;

interface FiltersProps {
  readonly operacion: OperacionCatalogo;
  readonly locale: 'es' | 'en';
  readonly initialFilters?: PropertyFilters;
}

interface Estado {
  tipo: string;
  condicion: string;
  departamento: string;
  municipio: string;
  precioMin: string;
  precioMax: string;
  dormitorios: string;
  banos: string;
  areaMin: string;
  areaLoteMin: string;
  estrato: string;
  parqueaderos: string;
  amenidades: string[];
}

const VACIO: Estado = {
  tipo: '',
  condicion: '',
  departamento: '',
  municipio: '',
  precioMin: '',
  precioMax: '',
  dormitorios: '',
  banos: '',
  areaMin: '',
  areaLoteMin: '',
  estrato: '',
  parqueaderos: '',
  amenidades: [],
};

/** Campos que van en «Más filtros». */
const AVANZADOS = [
  'dormitorios',
  'banos',
  'parqueaderos',
  'estrato',
  'areaMin',
  'areaLoteMin',
] as const satisfies readonly (keyof Estado)[];

function estadoDeUrl(params: URLSearchParams, iniciales?: PropertyFilters): Estado {
  const f = { ...leerFiltrosDeUrl(params), ...iniciales };
  const texto = (v: string | number | undefined) => (v === undefined ? '' : String(v));
  return {
    tipo: texto(f.tipo),
    condicion: texto(f.condicion),
    departamento: texto(f.departamento),
    municipio: texto(f.municipio),
    // El precio se lee tal cual de la URL para no perder un valor mal escrito (AC2.2.3).
    precioMin: iniciales?.precioMin ? String(iniciales.precioMin) : (params.get('precioMin') ?? ''),
    precioMax: iniciales?.precioMax ? String(iniciales.precioMax) : (params.get('precioMax') ?? ''),
    dormitorios: texto(f.dormitorios),
    banos: texto(f.banos),
    areaMin: texto(f.areaMin),
    areaLoteMin: texto(f.areaLoteMin),
    estrato: texto(f.estrato),
    parqueaderos: texto(f.parqueaderos),
    amenidades: leerAmenidades(f.amenidades),
  };
}

const TEXTOS = {
  es: {
    title: 'Filtros',
    tipo: 'Tipo de inmueble',
    tipoTodos: 'Todos los tipos',
    condicion: 'Condición',
    condicionTodas: 'Cualquier condición',
    ubicacion: 'Ubicación',
    ubicacionPlaceholder: 'Departamento / municipio',
    sinResultados: 'Sin coincidencias',
    precio: 'Precio',
    precioDesde: 'Precio mínimo',
    precioHasta: 'Precio máximo',
    cualquierPrecio: 'Cualquier precio',
    desde: 'Desde',
    hasta: 'Hasta',
    masFiltros: 'Más filtros',
    menosFiltros: 'Menos filtros',
    dormitorios: 'Dormitorios mín.',
    banos: 'Baños mín.',
    area: 'Área construida mín. (m²)',
    areaLote: 'Área de lote mín. (m²)',
    estrato: 'Estrato',
    parqueaderos: 'Parqueaderos mín.',
    amenidades: 'Amenidades',
    amenidadesPlaceholder: 'Piscina, gimnasio…',
    aplicar: 'Buscar',
    limpiar: 'Limpiar',
    errUbicacion: 'Elige también el municipio.',
    errPrecioRango: 'El precio mínimo no puede ser mayor que el máximo.',
    errPrecioFormato: 'Escribe precios enteros, sin signo ni decimales.',
  },
  en: {
    title: 'Filters',
    tipo: 'Property Type',
    tipoTodos: 'All types',
    condicion: 'Condition',
    condicionTodas: 'Any condition',
    ubicacion: 'Location',
    ubicacionPlaceholder: 'Department / municipality',
    sinResultados: 'No matches',
    precio: 'Price',
    precioDesde: 'Minimum price',
    precioHasta: 'Maximum price',
    cualquierPrecio: 'Any price',
    desde: 'From',
    hasta: 'Up to',
    masFiltros: 'More filters',
    menosFiltros: 'Fewer filters',
    dormitorios: 'Min Bedrooms',
    banos: 'Min Bathrooms',
    area: 'Min Built Area (m²)',
    areaLote: 'Min Lot Area (m²)',
    estrato: 'Stratum',
    parqueaderos: 'Min Parking Spaces',
    amenidades: 'Amenities',
    amenidadesPlaceholder: 'Pool, gym…',
    aplicar: 'Search',
    limpiar: 'Clear',
    errUbicacion: 'Please choose a municipality too.',
    errPrecioRango: 'The minimum price cannot be greater than the maximum.',
    errPrecioFormato: 'Enter whole prices, without sign or decimals.',
  },
} as const;

/** Árbol departamento → municipio. El valor del municipio lleva el departamento: debe ser único. */
const UBICACIONES: CascaderOption[] = DEPARTAMENTOS.map((departamento) => ({
  value: departamento,
  label: departamento,
  children: municipiosDe(departamento).map((municipio) => ({
    value: `${departamento}|${municipio}`,
    label: municipio,
  })),
}));

/**
 * Panel de filtros del catálogo. La URL es la única fuente de verdad (AC2.2.2): «Buscar» solo
 * la escribe, y quien consume los filtros (CatalogClient) los lee de ella.
 * Arriba van los filtros básicos (tipo, ubicación y precio; la operación la da la página); el resto se despliega con
 * «Más filtros».
 */
export function Filters(props: FiltersProps) {
  return (
    <FiltrosMantine>
      <PanelFiltros {...props} />
    </FiltrosMantine>
  );
}

function PanelFiltros({ operacion, locale, initialFilters }: FiltersProps) {
  const searchParams = useSearchParams();
  const t = TEXTOS[locale];
  const rango = RANGO_PRECIO[operacion];
  // Venta: las cuatro; alquiler: a estrenar o usado; proyectos: ninguna (no se muestra).
  const condiciones = condicionesDe(operacion);

  const [estado, setEstado] = useState<Estado>(() =>
    estadoDeUrl(new URLSearchParams(searchParams.toString()), initialFilters),
  );
  const cambiar = <K extends keyof Estado>(clave: K, valor: Estado[K]) =>
    setEstado((actual) => ({ ...actual, [clave]: valor }));

  const avanzadosActivos =
    AVANZADOS.filter((clave) => estado[clave] !== '').length + estado.amenidades.length;
  const [abierto, setAbierto] = useState(avanzadosActivos > 0);

  // La URL cambia por fuera (atrás/adelante, «Limpiar» de otra parte): los controles la siguen.
  const primerRender = useRef(true);
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false;
      return;
    }
    setEstado(estadoDeUrl(new URLSearchParams(searchParams.toString())));
  }, [searchParams]);

  // AC2.2.3: las combinaciones que el backend rechazaría se impiden antes de pedir.
  const errores = validarFiltros({
    departamento: estado.departamento || undefined,
    municipio: estado.municipio || undefined,
    precioMin: estado.precioMin === '' ? undefined : Number(estado.precioMin),
    precioMax: estado.precioMax === '' ? undefined : Number(estado.precioMax),
  });
  const hayErrores = tieneErrores(errores);
  const errorUbicacion = errores.ubicacion && estado.departamento ? t.errUbicacion : null;
  const errorPrecio =
    errores.precio === null
      ? null
      : errores.precio === 'rango'
        ? t.errPrecioRango
        : t.errPrecioFormato;

  const parametros = (e: Estado) => {
    const params = new URLSearchParams();
    const poner = (clave: string, valor: string) => {
      if (valor) params.set(clave, valor);
    };
    poner('tipo', e.tipo);
    poner('condicion', e.condicion);
    poner('departamento', e.departamento);
    poner('municipio', e.municipio);
    poner('precioMin', e.precioMin);
    poner('precioMax', e.precioMax);
    poner('dormitorios', e.dormitorios);
    poner('banos', e.banos);
    poner('areaMin', e.areaMin);
    poner('estrato', e.estrato);
    poner('areaLoteMin', e.areaLoteMin);
    poner('parqueaderos', e.parqueaderos);
    // Orden del catálogo: las mismas amenidades dan siempre la misma URL.
    poner('amenidades', leerAmenidades(e.amenidades.join(',')).join(','));
    return params;
  };

  // La URL se escribe con la History API y no con router.push: así no se vuelve a pedir la página
  // al servidor (AC2.2.5) y useSearchParams se actualiza igual.
  const aplicar = () => {
    const consulta = parametros(estado).toString();
    const ruta = window.location.pathname;
    window.history.pushState(null, '', consulta ? `${ruta}?${consulta}` : ruta);
  };

  const limpiar = () => {
    setEstado(VACIO);
    window.history.pushState(null, '', window.location.pathname);
  };

  // Precio: el extremo izquierdo es «sin mínimo» y el derecho «sin tope».
  const precioMinNum = estado.precioMin === '' ? 0 : Number(estado.precioMin);
  const precioMaxNum = estado.precioMax === '' ? rango.max : Number(estado.precioMax);
  const deslizador: [number, number] = [
    Number.isFinite(precioMinNum) ? Math.min(Math.max(precioMinNum, 0), rango.max) : 0,
    Number.isFinite(precioMaxNum) ? Math.min(Math.max(precioMaxNum, 0), rango.max) : rango.max,
  ];
  const etiquetaPrecio = (valor: number) =>
    valor >= rango.max ? `${precioCorto(rango.max, locale)}+` : precioCorto(valor, locale);
  const resumenPrecio =
    estado.precioMin === '' && estado.precioMax === ''
      ? t.cualquierPrecio
      : estado.precioMax === ''
        ? `${t.desde} ${precioCorto(deslizador[0], locale)}`
        : estado.precioMin === ''
          ? `${t.hasta} ${precioCorto(deslizador[1], locale)}`
          : `${precioCorto(deslizador[0], locale)} – ${precioCorto(deslizador[1], locale)}`;

  const ubicacion = estado.departamento
    ? estado.municipio
      ? [estado.departamento, `${estado.departamento}|${estado.municipio}`]
      : [estado.departamento]
    : null;

  const numero = (
    clave: (typeof AVANZADOS)[number],
    etiqueta: string,
    opciones: { max: number; min?: number },
  ) => (
    <NumberInput
      id={`filtro-${clave}`}
      label={etiqueta}
      placeholder={etiqueta}
      value={estado[clave]}
      onChange={(valor) => cambiar(clave, valor === '' ? '' : String(valor))}
      min={opciones.min ?? 0}
      max={opciones.max}
      allowNegative={false}
      allowDecimal={false}
      clampBehavior="strict"
      hideControls
      classNames={{ label: styles.label }}
    />
  );

  return (
    <section className={styles.container} aria-labelledby="filtros-titulo">
      <h2 id="filtros-titulo" className={styles.visuallyHidden}>
        {t.title}
      </h2>

      <div className={condiciones.length > 0 ? styles.basicosConCondicion : styles.basicos}>
        <Select
          id="filtro-tipo"
          label={t.tipo}
          placeholder={t.tipoTodos}
          data={TIPOS_INMUEBLE_CATALOGO.map((opcion) => ({
            value: opcion.value,
            label: opcion.label[locale],
          }))}
          value={estado.tipo || null}
          onChange={(valor) => cambiar('tipo', valor ?? '')}
          searchable
          clearable
          nothingFoundMessage={t.sinResultados}
          comboboxProps={{ shadow: 'md' }}
          classNames={{ label: styles.label }}
        />

        {condiciones.length > 0 && (
          <Select
            id="filtro-condicion"
            label={t.condicion}
            placeholder={t.condicionTodas}
            data={condiciones.map((opcion) => ({
              value: opcion.value,
              label: opcion.label[locale],
            }))}
            value={condiciones.some((c) => c.value === estado.condicion) ? estado.condicion : null}
            onChange={(valor) => cambiar('condicion', valor ?? '')}
            clearable
            comboboxProps={{ shadow: 'md' }}
            classNames={{ label: styles.label }}
          />
        )}

        <Cascader
          id="filtro-ubicacion"
          label={t.ubicacion}
          placeholder={t.ubicacionPlaceholder}
          data={UBICACIONES}
          value={ubicacion}
          onChange={(ruta) => {
            const [departamento = '', hoja = ''] = ruta ?? [];
            setEstado((actual) => ({
              ...actual,
              departamento,
              municipio: hoja.split('|')[1] ?? '',
            }));
          }}
          searchable
          clearable
          closeOnSelect
          nothingFoundMessage={t.sinResultados}
          comboboxProps={{ shadow: 'md' }}
          error={errorUbicacion}
          classNames={{ label: styles.label }}
        />

        <div className={styles.field}>
          <div className={styles.precioCabecera}>
            <span id="filtro-precio" className={styles.label}>
              {t.precio}
            </span>
            <span className={styles.precioResumen} aria-live="polite">
              {resumenPrecio}
            </span>
          </div>
          <RangeSlider
            aria-labelledby="filtro-precio"
            min={0}
            max={rango.max}
            step={rango.paso}
            minRange={rango.paso}
            value={deslizador}
            onChange={([desde, hasta]) =>
              setEstado((actual) => ({
                ...actual,
                precioMin: desde <= 0 ? '' : String(desde),
                precioMax: hasta >= rango.max ? '' : String(hasta),
              }))
            }
            label={etiquetaPrecio}
            thumbFromLabel={t.precioDesde}
            thumbToLabel={t.precioHasta}
            thumbValueText={etiquetaPrecio}
            classNames={{ root: styles.deslizador }}
          />
          {errorPrecio && (
            <p className={styles.error} role="alert">
              {errorPrecio}
            </p>
          )}
        </div>
      </div>

      <Collapse expanded={abierto} id="filtros-avanzados">
        <div className={styles.avanzados}>
          {numero('dormitorios', t.dormitorios, { max: 99 })}
          {numero('banos', t.banos, { max: 99 })}
          {numero('parqueaderos', t.parqueaderos, { max: 99 })}
          {/* Estrato: un solo dígito entre 1 y 6. */}
          {numero('estrato', t.estrato, { min: 1, max: 6 })}
          {numero('areaMin', t.area, { max: 999_999 })}
          {numero('areaLoteMin', t.areaLote, { max: 9_999_999 })}
          <MultiSelect
            id="filtro-amenidades"
            label={t.amenidades}
            placeholder={estado.amenidades.length ? undefined : t.amenidadesPlaceholder}
            data={AMENIDADES_CATALOGO.map((a) => ({ value: a.value, label: a.label[locale] }))}
            value={estado.amenidades}
            onChange={(valores) => cambiar('amenidades', valores)}
            searchable
            clearable
            nothingFoundMessage={t.sinResultados}
            comboboxProps={{ shadow: 'md' }}
            classNames={{ root: styles.amenidades, label: styles.label }}
          />
        </div>
      </Collapse>

      <div className={styles.actions}>
        <Button
          variant="subtle"
          color="dark"
          px="xs"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          aria-controls="filtros-avanzados"
          rightSection={
            avanzadosActivos > 0 ? (
              <Badge size="sm" circle color="myGreen">
                {avanzadosActivos}
              </Badge>
            ) : undefined
          }
          leftSection={
            <svg
              aria-hidden="true"
              width="12"
              height="8"
              viewBox="0 0 12 8"
              className={abierto ? styles.chevronAbierto : styles.chevron}
            >
              <path
                d="M1 1.5l5 5 5-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          }
        >
          {abierto ? t.menosFiltros : t.masFiltros}
        </Button>
        <div className={styles.botones}>
          <Button variant="default" onClick={limpiar}>
            {t.limpiar}
          </Button>
          <Button onClick={aplicar} disabled={hayErrores}>
            {t.aplicar}
          </Button>
        </div>
      </div>
    </section>
  );
}
