'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from '@mantine/form';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Checkbox,
  Fieldset,
  Group,
  List,
  Modal,
  NumberInput,
  Select,
  SimpleGrid,
  Switch,
  Tabs,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import type { PropertyDetail, Translatable } from '@jf/shared-types';
import {
  aCuerpo,
  decimal,
  desdeInmueble,
  entero,
  faltantesParaPublicar,
  formularioVacio,
  MAX_VIDEOS,
  conTraduccionAutomatica,
  nuevaFilaPuntoInteres,
  todasConTraduccionAutomatica,
  traduccionesPorReintentar,
  type TextoBilingue,
  PERSONALIZADO,
  validarFormulario,
  type FormInmueble,
} from '@/lib/admin-inmueble-form';
import {
  activarInmueble,
  actualizarInmueble,
  crearInmueble,
  eliminarInmueble,
} from '@/lib/admin-propiedades';
import { EstadoPublicacion } from '@/components/admin/EstadoPublicacion';
import { ApiError } from '@/lib/api-error';
import {
  MENSAJE_GUARDADO_SIN_RESPUESTA,
  esTiempoAgotado,
  mensajePapelera,
} from '@/lib/mensajes-panel';
import { invalidarPanel } from '@/lib/admin-query-client';
import { ArrowLeftIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react/ssr';
import { FotosEditor } from '@/components/admin/FotosEditor';
import { PanoramasEditor } from '@/components/admin/PanoramasEditor';
import { IconoPuntoInteres } from '@/components/catalog/IconoPuntoInteres';
import { VistaPreviaInmueble } from '@/components/admin/VistaPreviaInmueble';
import { AvisoBorrador, useBorradorInmueble } from '@/components/admin/BorradorInmueble';
import { useEnLinea } from '@/components/admin/useEnLinea';
import { CATEGORIAS_PUNTO_INTERES } from '@/lib/puntos-interes';
import { estadoTraduccion, type EstadoTraduccion } from '@/lib/traduccion';
import { condicionesDe, leerCondicion, TIPOS_INMUEBLE_CATALOGO } from '@/lib/catalog-filters';
import { DEPARTAMENTOS, municipiosDe } from '@/lib/consignment/locations';
import styles from './InmuebleForm.module.css';

/** Estratos socioeconómicos de Colombia (1 a 6); el backend rechaza otros valores. */
const ESTRATOS = ['1', '2', '3', '4', '5', '6'];

const OPERACIONES = [
  { value: 'VENTA', label: 'Venta' },
  { value: 'ALQUILER', label: 'Alquiler' },
  { value: 'PROYECTO_SOBRE_PLANOS', label: 'Proyecto sobre planos' },
];
const TIPOS = TIPOS_INMUEBLE_CATALOGO.map((t) => ({ value: t.value, label: t.label.es }));
const CATEGORIAS = [
  ...CATEGORIAS_PUNTO_INTERES.map((c) => ({ value: c.value, label: c.es })),
  { value: PERSONALIZADO, label: 'Otro' },
];
const AMENIDADES = [
  { value: 'PISCINA', label: 'Piscina' },
  { value: 'CANCHA', label: 'Cancha' },
  { value: 'GIMNASIO', label: 'Gimnasio' },
];

const MENSAJE_CONFLICTO =
  'Otra persona guardó cambios en este inmueble mientras usted editaba. Lo que escribió sigue aquí: ' +
  'copie lo que necesite, recargue la página y vuelva a aplicarlo.';

/** Videos que el backend rechazó, con su posición y el motivo en español (AC4.3.1). */
function videosRechazados(error: unknown): { indice: number; motivo: string }[] {
  if (!(error instanceof ApiError) || error.status !== 422) return [];
  return (error.details ?? []).flatMap(({ field, issue }) => {
    const indice = /^videos\.(\d+)$/.exec(field ?? '')?.[1];
    return indice && issue ? [{ indice: Number(indice), motivo: issue }] : [];
  });
}

function mensajeDeError(error: unknown): string {
  if (esTiempoAgotado(error)) return MENSAJE_GUARDADO_SIN_RESPUESTA;
  if (error instanceof ApiError && error.status === 409) return MENSAJE_CONFLICTO;
  const videos = videosRechazados(error);
  if (videos.length > 0)
    return `No se guardó. ${videos.map((v) => `Video ${v.indice + 1}: ${v.motivo}`).join(' ')}`;
  if (error instanceof ApiError && error.status === 422)
    return 'El servidor rechazó algunos datos. Revise los campos e intente de nuevo.';
  return 'No se pudo guardar. Revise su conexión e intente de nuevo.';
}

interface InmuebleFormProps {
  readonly locale: string;
  /** Sin inmueble se crea uno nuevo; con inmueble se edita. */
  readonly inmueble?: PropertyDetail;
}

/** Editor de inmuebles del panel (AC4.1.2–AC4.1.8), solo en español (US4.1). */
type CampoNumerico =
  | 'precio'
  | 'administracion'
  | 'predial'
  | 'areaConstruida'
  | 'areaLote'
  | 'dormitorios'
  | 'banos'
  | 'parqueaderos'
  | 'deposito'
  | 'proyecto.unidadesDisponibles';

export function InmuebleForm({ locale, inmueble }: InmuebleFormProps) {
  const router = useRouter();
  // AC7.5.6: sin conexión no se guarda, no se activa ni se elimina; lo escrito se conserva.
  const enLinea = useEnLinea();
  const editando = inmueble !== undefined;
  // Versión que el backend conoce; se envía en cada PUT para detectar conflictos (AC4.1.8).
  const [updatedAt, setUpdatedAt] = useState(inmueble?.updatedAt ?? '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [estado, setEstado] = useState(inmueble?.status);
  // Último estado guardado: decide qué inglés quedó viejo y alimenta la vista previa (AC4.1.9).
  const [guardadoBase, setGuardadoBase] = useState(inmueble);
  const [pestana, setPestana] = useState<string | null>('editar');
  const [recienPublicado, setRecienPublicado] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);

  const eliminar = async () => {
    if (!inmueble) return;
    setEliminando(true);
    setErrorEliminar(null);
    try {
      await eliminarInmueble(inmueble.id);
      void invalidarPanel({ soloInactivas: true });
      router.push(`/${locale}/admin/propiedades`);
    } catch (e) {
      // 404/409: otra operación o un borrado definitivo; el listado se vuelve a pedir.
      setErrorEliminar(mensajePapelera(e, inmueble.codigo, 'eliminar'));
      void invalidarPanel({ soloInactivas: true });
      setEliminando(false);
    }
  };

  const form = useForm<FormInmueble>({
    mode: 'controlled',
    initialValues: inmueble ? desdeInmueble(inmueble) : formularioVacio(),
    validate: (valores) => validarFormulario(valores) as Record<string, string>,
  });
  const v = form.getValues();
  // AC7.5.5: borrador local de lo no guardado; se compara con la versión que se abrió.
  const borrador = useBorradorInmueble(form, inmueble?.id, inmueble?.updatedAt ?? '');

  /**
   * Campos numéricos como en los filtros del catálogo: teclado numérico en el celular y sin
   * letras. El formulario guarda texto; la validación y `aCuerpo` lo convierten.
   */
  const numerico = (ruta: CampoNumerico) => {
    const props = form.getInputProps(ruta);
    const texto: unknown = props.value;
    // Como número para que el campo lo pinte con sus separadores («85.5» → «85,5»).
    const valor: number | string =
      typeof texto !== 'string'
        ? ''
        : texto.trim() === ''
          ? texto
          : (decimal(texto) ?? entero(texto) ?? texto);
    return {
      ...props,
      value: valor,
      onChange: (valor: number | string) => form.setFieldValue(ruta, String(valor)),
      hideControls: true,
      allowNegative: false,
    };
  };
  const pesos = (ruta: CampoNumerico) => ({
    ...numerico(ruta),
    allowDecimal: false,
    thousandSeparator: '.',
    decimalSeparator: ',',
  });
  // El Select de Mantine solo se vacía a la vista con `null`; con '' deja escrito el valor anterior.
  const seleccion = (
    ruta: 'operacion' | 'tipo' | 'condicion' | 'departamento' | 'municipio' | 'estrato',
  ) => ({ ...form.getInputProps(ruta), value: v[ruta] || null });
  const conteo = (ruta: CampoNumerico) => ({ ...numerico(ruta), allowDecimal: false });
  const area = (ruta: CampoNumerico) => ({ ...numerico(ruta), decimalSeparator: ',' });
  const municipios = municipiosDe(v.departamento).map((m) => ({ value: m, label: m }));
  const faltan = faltantesParaPublicar(v, v.fotos.length);

  const activo = estado === 'ACTIVE';

  // AC4.1.6: guardar nunca cambia el estado; «Guardar y activar» guarda y luego activa.
  const guardarCon = (activar: boolean) =>
    form.onSubmit(
      async (valores) => {
        setError(null);
        setGuardado(false);
        setRecienPublicado(false);
        if (!enLinea) {
          setError('Sin conexión: lo escrito se conserva. Guarde cuando vuelva la conexión.');
          return;
        }
        if (activo && faltan.length > 0) {
          setError(
            `No se puede guardar: un inmueble publicado debe estar completo. Falta: ${faltan.join(', ')}.`,
          );
          return;
        }
        setGuardando(true);
        try {
          if (!editando) {
            const creado = await crearInmueble(aCuerpo(valores, 'crear'));
            borrador.limpiar();
            router.push(`/${locale}/admin/propiedades/${creado.id}`);
            return;
          }
          const actualizado = await actualizarInmueble(
            inmueble.id,
            aCuerpo(valores, 'editar', guardadoBase),
            updatedAt,
          );
          setUpdatedAt(actualizado.updatedAt);
          setEstado(actualizado.status);
          // Los textos vuelven traducidos: el formulario pasa a lo guardado, sin cambios pendientes.
          setGuardadoBase(actualizado);
          const guardados = desdeInmueble(actualizado);
          form.setValues(guardados);
          form.resetDirty(guardados);
          borrador.limpiar();
          if (activar && faltan.length === 0) {
            await activarInmueble(inmueble.id);
            setEstado('ACTIVE');
            setRecienPublicado(true);
          }
          setGuardado(true);
        } catch (e) {
          setError(mensajeDeError(e));
          for (const { indice, motivo } of videosRechazados(e)) {
            form.setFieldError(`videos.${indice}`, motivo);
            setPestana('editar');
          }
        } finally {
          setGuardando(false);
          // AC7.4.6: lo guardado deja viejas las listas del panel; el editor ya tiene lo nuevo.
          void invalidarPanel({ soloInactivas: true });
        }
      },
      // Los errores están en la pestaña «Editar»: si se guarda desde una vista previa, se vuelve.
      () => setPestana('editar'),
    );
  const guardar = guardarCon(false);
  const guardarYActivar = guardarCon(true);

  /** Estado del inglés tal como está guardado; sin español guardado no hay nada que traducir. */
  const estadoGuardado = (campo: Translatable | undefined): EstadoTraduccion | undefined =>
    campo?.es?.trim() ? estadoTraduccion(campo) : undefined;

  /**
   * Indicador «Actualizada»/«Pendiente» (AC0.5.11) e interruptor de traducción automática del
   * campo (AC4.1.4). Sin valor, la traducción automática está activa.
   */
  const controlTraduccion = (
    ruta: string,
    texto: TextoBilingue,
    nombre: string,
    estado: EstadoTraduccion | undefined,
  ) => (
    <Group gap="sm" wrap="wrap" className={styles.traduccion}>
      {estado && (
        <Badge size="sm" variant="light" color={estado === 'Actualizada' ? 'myGreen' : 'yellow'}>
          Inglés: {estado}
        </Badge>
      )}
      <Switch
        size="sm"
        label="Traducción automática"
        aria-label={`Traducción automática: ${nombre}`}
        checked={texto.auto !== false}
        onChange={(e) => form.setFieldValue(`${ruta}.auto`, e.currentTarget.checked)}
      />
    </Group>
  );

  /** Ayuda del campo en inglés según el interruptor (AC0.5.1, AC0.5.11). */
  const ayudaIngles = (texto: TextoBilingue) =>
    texto.auto === false
      ? 'Traducción automática apagada: escriba el inglés a mano.'
      : 'Opcional. Si lo deja vacío, se traduce automáticamente del español al guardar.';

  const bilingue = (campo: 'titulo' | 'descripcion' | 'acabados', etiqueta: string) => {
    const Campo = campo === 'titulo' ? TextInput : Textarea;
    const extra = campo === 'titulo' ? {} : { autosize: true, minRows: 3 };
    return (
      <div>
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Campo
            label={`${etiqueta} (español)`}
            withAsterisk={campo === 'titulo'}
            {...extra}
            {...form.getInputProps(`${campo}.es`)}
          />
          <Campo
            label={`${etiqueta} (inglés)`}
            description={ayudaIngles(v[campo])}
            {...extra}
            {...form.getInputProps(`${campo}.en`)}
          />
        </SimpleGrid>
        {controlTraduccion(campo, v[campo], etiqueta, estadoGuardado(guardadoBase?.[campo]))}
      </div>
    );
  };

  const porReintentar = editando ? traduccionesPorReintentar(v, guardadoBase) : [];

  return (
    <form onSubmit={guardar} noValidate className={styles.formulario}>
      <Button
        component={Link}
        href={`/${locale}/admin/propiedades`}
        variant="subtle"
        size="compact-sm"
        leftSection={<ArrowLeftIcon size={16} aria-hidden />}
        className={styles.volver}
        onClick={(evento) => {
          // Volver descarta lo no guardado: se pide confirmación solo si hay cambios.
          if (form.isDirty()) {
            evento.preventDefault();
            setConfirmarSalida(true);
          }
        }}
      >
        Volver a inmuebles
      </Button>
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
        <div>
          <Title order={1} className={styles.titulo}>
            {editando ? 'Editar inmueble' : 'Nuevo inmueble'}
          </Title>
          {editando ? (
            <Group gap="xs" mt={4}>
              <Badge variant="outline">{inmueble.codigo}</Badge>
              <EstadoPublicacion activo={estado === 'ACTIVE'} />
            </Group>
          ) : (
            <Text c="dimmed" size="sm">
              Se guarda oculto y recibe su código. Después agregue las fotos y use «Guardar y
              activar».
            </Text>
          )}
        </div>
      </Group>

      {borrador.pendiente && (
        <AvisoBorrador
          borrador={borrador.pendiente}
          versionActual={inmueble?.updatedAt ?? ''}
          onRecuperar={borrador.recuperar}
          onDescartar={borrador.descartar}
        />
      )}

      {editando && faltan.length > 0 && (
        <Alert
          color="yellow"
          variant="light"
          role="status"
          title={activo ? 'Falta para mantenerlo publicado' : 'Falta para publicarlo'}
        >
          <List size="sm">
            {faltan.map((f) => (
              <List.Item key={f}>{f}</List.Item>
            ))}
          </List>
        </Alert>
      )}

      <Tabs value={pestana} onChange={setPestana} keepMounted={false}>
        {/* Etiquetas cortas: las tres caben en una fila en un celular de 360 px. */}
        <Tabs.List mb="md" grow>
          <Tabs.Tab value="editar">Editar</Tabs.Tab>
          <Tabs.Tab value="tarjeta">Ver tarjeta</Tabs.Tab>
          <Tabs.Tab value="ficha">Ver ficha</Tabs.Tab>
        </Tabs.List>

        {/* «Editar» queda montado al cambiar de pestaña: conserva el estado interno (p. ej. fotos
            subiendo). Las vistas previas se montan solo al abrirlas. */}
        <Tabs.Panel value="editar" keepMounted>
          <div className={styles.pila}>
            <Fieldset legend="Operación y tipo">
              <SimpleGrid cols={{ base: 1, sm: 3 }}>
                <Select
                  label="Operación"
                  withAsterisk
                  data={OPERACIONES}
                  {...seleccion('operacion')}
                />
                <Select label="Tipo de inmueble" withAsterisk data={TIPOS} {...seleccion('tipo')} />
                {v.operacion !== 'PROYECTO_SOBRE_PLANOS' && (
                  <Select
                    label="Condición"
                    placeholder="Sin especificar"
                    data={condicionesDe(v.operacion).map((c) => ({
                      value: c.value,
                      label: c.label.es,
                    }))}
                    clearable
                    {...seleccion('condicion')}
                    onChange={(valor) =>
                      form.setFieldValue('condicion', leerCondicion(valor ?? '') ?? '')
                    }
                  />
                )}
              </SimpleGrid>
              <Switch
                mt="md"
                label="Destacado en la portada"
                {...form.getInputProps('destacada', { type: 'checkbox' })}
              />
            </Fieldset>

            <Fieldset legend="Fotos">
              <FotosEditor
                fotos={v.fotos}
                onChange={(fotos) => form.setFieldValue('fotos', fotos)}
              />
            </Fieldset>

            {/* Bloques aparte de la grilla de fotos (AC4.3.6): los videos son enlaces, no archivos. */}
            <Fieldset legend="Videos de YouTube">
              <div className={styles.pila}>
                <Text size="sm" c="dimmed">
                  Hasta {MAX_VIDEOS} enlaces: youtube.com/watch?v=…, youtu.be/…,
                  youtube.com/shorts/… o youtube.com/embed/…. Al guardar se comprueba que el video
                  exista.
                </Text>
                {v.videos.map((_, i) => (
                  <div key={i} className={styles.filaVideo}>
                    <TextInput
                      label={`Video ${i + 1}`}
                      placeholder="https://youtu.be/…"
                      inputMode="url"
                      {...form.getInputProps(`videos.${i}`)}
                    />
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      size="lg"
                      className={styles.quitarPunto}
                      aria-label={`Quitar video ${i + 1}`}
                      onClick={() => form.removeListItem('videos', i)}
                    >
                      <TrashIcon size={18} aria-hidden />
                    </ActionIcon>
                  </div>
                ))}
                <Button
                  variant="light"
                  leftSection={<PlusIcon size={16} aria-hidden />}
                  className={styles.agregarPunto}
                  disabled={v.videos.length >= MAX_VIDEOS}
                  onClick={() => form.insertListItem('videos', '')}
                >
                  Agregar video
                </Button>
              </div>
            </Fieldset>

            <Fieldset legend="Panorámicas 360°">
              <PanoramasEditor
                panoramas={v.panoramas}
                onChange={(panoramas) => form.setFieldValue('panoramas', panoramas)}
              />
            </Fieldset>

            <Fieldset legend="Textos">
              <div className={styles.pila}>
                {/* Interruptor global (AC4.1.4): mismo valor para todos los campos traducibles. */}
                <Switch
                  label="Traducir automáticamente todos los campos al inglés"
                  description="Incluye la etapa del proyecto y los puntos de interés."
                  checked={todasConTraduccionAutomatica(v)}
                  onChange={(e) =>
                    form.setValues(conTraduccionAutomatica(v, e.currentTarget.checked))
                  }
                />
                {bilingue('titulo', 'Título')}
                {bilingue('descripcion', 'Descripción')}
                {bilingue('acabados', 'Acabados')}
              </div>
            </Fieldset>

            <Fieldset legend="Ubicación">
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <Select
                  label="Departamento"
                  withAsterisk
                  data={[...DEPARTAMENTOS]}
                  {...seleccion('departamento')}
                  onChange={(valor) => {
                    form.setFieldValue('departamento', valor ?? '');
                    form.setFieldValue('municipio', '');
                  }}
                />
                <Select
                  label="Municipio"
                  withAsterisk
                  data={municipios}
                  disabled={!v.departamento}
                  {...seleccion('municipio')}
                />
              </SimpleGrid>
              <TextInput
                mt="md"
                type="url"
                label="Enlace de Google Maps"
                description="Opcional. Muestra «Ver en el mapa» en la ficha y abre este punto en Google Maps: cualquiera podrá verlo."
                placeholder="https://maps.app.goo.gl/…"
                {...form.getInputProps('enlaceMapa')}
              />
            </Fieldset>

            <Fieldset legend="Precio y costos">
              <SimpleGrid cols={{ base: 1, sm: 3 }}>
                <NumberInput
                  label={v.operacion === 'ALQUILER' ? 'Precio mensual (COP)' : 'Precio (COP)'}
                  withAsterisk
                  {...pesos('precio')}
                />
                <NumberInput label="Administración mensual (COP)" {...pesos('administracion')} />
                <NumberInput label="Predial anual (COP)" {...pesos('predial')} />
              </SimpleGrid>
            </Fieldset>

            <Fieldset legend="Características">
              <SimpleGrid cols={{ base: 2, sm: 4 }}>
                <Select
                  label="Estrato"
                  placeholder="Sin estrato"
                  data={ESTRATOS}
                  clearable
                  allowDeselect
                  {...seleccion('estrato')}
                  onChange={(valor) => form.setFieldValue('estrato', valor ?? '')}
                />
                <TextInput
                  label="Antigüedad"
                  placeholder="p. ej. 5 años"
                  {...form.getInputProps('antiguedad')}
                />
                <NumberInput label="Área construida (m²)" {...area('areaConstruida')} />
                <NumberInput label="Área del lote (m²)" {...area('areaLote')} />
                <NumberInput label="Habitaciones" {...conteo('dormitorios')} />
                <NumberInput label="Baños" {...conteo('banos')} />
                <NumberInput label="Parqueaderos" {...conteo('parqueaderos')} />
                <NumberInput label="Cuartos útiles" {...conteo('deposito')} />
              </SimpleGrid>
              <Checkbox.Group mt="md" label="Amenidades" {...form.getInputProps('amenidades')}>
                <Group mt="xs">
                  {AMENIDADES.map((a) => (
                    <Checkbox key={a.value} value={a.value} label={a.label} />
                  ))}
                </Group>
              </Checkbox.Group>
            </Fieldset>

            <Fieldset legend="Puntos de interés">
              <div className={styles.pila}>
                {v.puntosInteres.length === 0 && (
                  <Text size="sm" c="dimmed">
                    Sin puntos de interés. Agregue colegios, transporte, comercio u otros lugares
                    cercanos.
                  </Text>
                )}
                {v.puntosInteres.map((p, i) => {
                  const personalizado = p.categoria === PERSONALIZADO;
                  return (
                    <div key={p.id} className={styles.puntoInteres}>
                      <Select
                        label="Categoría"
                        withAsterisk
                        placeholder="Elija una categoría"
                        data={CATEGORIAS}
                        allowDeselect={false}
                        // El mismo icono que verá el visitante en la ficha (AC2.4.4).
                        leftSection={
                          p.categoria ? (
                            <IconoPuntoInteres categoria={p.categoria} size={18} />
                          ) : null
                        }
                        renderOption={({ option }) => (
                          <Group gap="xs" wrap="nowrap">
                            <IconoPuntoInteres categoria={option.value} size={18} />
                            <span>{option.label}</span>
                          </Group>
                        )}
                        {...form.getInputProps(`puntosInteres.${i}.categoria`)}
                      />
                      <TextInput
                        label={personalizado ? 'Punto de interés (español)' : 'Detalle (español)'}
                        withAsterisk={personalizado}
                        description={
                          personalizado
                            ? undefined
                            : 'Opcional. Sin detalle se muestra la categoría.'
                        }
                        placeholder={personalizado ? 'Parque principal' : 'Colegio a 5 minutos'}
                        {...form.getInputProps(`puntosInteres.${i}.etiqueta.es`)}
                      />
                      <TextInput
                        label={personalizado ? 'Punto de interés (inglés)' : 'Detalle (inglés)'}
                        description={
                          p.etiqueta.auto === false
                            ? 'Traducción automática apagada: escriba el inglés a mano.'
                            : 'Opcional. Vacío: se traduce del español al guardar.'
                        }
                        {...form.getInputProps(`puntosInteres.${i}.etiqueta.en`)}
                      />
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        size="lg"
                        className={styles.quitarPunto}
                        aria-label={`Quitar punto de interés ${i + 1}`}
                        onClick={() => form.removeListItem('puntosInteres', i)}
                      >
                        <TrashIcon size={18} aria-hidden />
                      </ActionIcon>
                      <div className={styles.traduccionPunto}>
                        {controlTraduccion(
                          `puntosInteres.${i}.etiqueta`,
                          p.etiqueta,
                          `punto de interés ${i + 1}`,
                          p.estado,
                        )}
                      </div>
                    </div>
                  );
                })}
                <Button
                  variant="light"
                  leftSection={<PlusIcon size={16} aria-hidden />}
                  className={styles.agregarPunto}
                  onClick={() => form.insertListItem('puntosInteres', nuevaFilaPuntoInteres())}
                >
                  Agregar punto de interés
                </Button>
              </div>
            </Fieldset>

            {v.operacion === 'PROYECTO_SOBRE_PLANOS' && (
              <Fieldset legend="Proyecto sobre planos">
                <div className={styles.pila}>
                  <div>
                    <SimpleGrid cols={{ base: 1, sm: 2 }}>
                      <TextInput
                        label="Etapa (español)"
                        {...form.getInputProps('proyecto.etapa.es')}
                      />
                      <TextInput
                        label="Etapa (inglés)"
                        description={ayudaIngles(v.proyecto.etapa)}
                        {...form.getInputProps('proyecto.etapa.en')}
                      />
                    </SimpleGrid>
                    {controlTraduccion(
                      'proyecto.etapa',
                      v.proyecto.etapa,
                      'Etapa',
                      estadoGuardado(guardadoBase?.proyecto?.etapa),
                    )}
                  </div>
                  <SimpleGrid cols={{ base: 1, sm: 2 }}>
                    <TextInput
                      label="Entrega estimada"
                      placeholder="AAAA-MM"
                      {...form.getInputProps('proyecto.fechaEntregaEstimada')}
                    />
                    <NumberInput
                      label="Unidades disponibles"
                      {...conteo('proyecto.unidadesDisponibles')}
                    />
                  </SimpleGrid>
                </div>
              </Fieldset>
            )}
          </div>
        </Tabs.Panel>
        <Tabs.Panel value="tarjeta">
          <VistaPreviaInmueble tipo="tarjeta" valores={v} guardado={guardadoBase} />
        </Tabs.Panel>
        <Tabs.Panel value="ficha">
          <VistaPreviaInmueble tipo="ficha" valores={v} guardado={guardadoBase} />
        </Tabs.Panel>
      </Tabs>

      {error && (
        <Alert color="red" variant="light" role="alert">
          {error}
        </Alert>
      )}
      {guardado && (
        <Alert color="myGreen" variant="light">
          {recienPublicado
            ? 'Cambios guardados. Publicado: ya aparece en el sitio.'
            : activo
              ? 'Cambios guardados. Sigue publicado.'
              : 'Cambios guardados. Sigue oculto.'}
        </Alert>
      )}

      {/* AC0.5.6: reintentar traduce solo los campos «Pendiente» con traducción automática. */}
      {porReintentar.length > 0 && (
        <Alert color="yellow" variant="light" role="status" title="Traducción al inglés pendiente">
          <Text size="sm" mb="sm">
            Quedó pendiente en: {porReintentar.join(', ')}. Mientras tanto, la página en inglés
            muestra el español o la traducción anterior.
          </Text>
          <Button
            size="xs"
            variant="default"
            loading={guardando}
            disabled={!enLinea}
            onClick={() => guardar()}
          >
            Reintentar traducción
          </Button>
        </Alert>
      )}

      <div className={styles.acciones}>
        {editando && !activo ? (
          <Group gap="sm" className={styles.botonesGuardar}>
            <Button
              loading={guardando}
              size="md"
              onClick={() => guardarYActivar()}
              disabled={faltan.length > 0 || !enLinea}
            >
              Guardar y activar
            </Button>
            <Button
              type="submit"
              variant="default"
              loading={guardando}
              disabled={!enLinea}
              size="md"
            >
              Guardar sin activar
            </Button>
          </Group>
        ) : (
          <Button type="submit" loading={guardando} disabled={!enLinea} size="md">
            Guardar
          </Button>
        )}
        {editando && (
          <Button
            variant="subtle"
            color="red"
            size="md"
            disabled={!enLinea}
            onClick={() => {
              setErrorEliminar(null);
              setConfirmarEliminar(true);
            }}
          >
            Eliminar inmueble
          </Button>
        )}
      </div>

      {editando && (
        <Modal
          opened={confirmarEliminar}
          onClose={() => setConfirmarEliminar(false)}
          title={`¿Eliminar ${inmueble.codigo}?`}
          centered
        >
          <Text size="sm" mb="md">
            El inmueble {inmueble.codigo} dejará de aparecer en el sitio y pasará a la papelera.
            Allí se guarda 30 días y se puede restaurar; después se borra definitivamente con sus
            fotos.
          </Text>
          {errorEliminar && (
            <Alert color="red" variant="light" mb="md">
              {errorEliminar}
            </Alert>
          )}
          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={() => setConfirmarEliminar(false)}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={eliminando}
              disabled={!enLinea}
              onClick={() => void eliminar()}
            >
              Sí, eliminar
            </Button>
          </Group>
        </Modal>
      )}
      {/* Modal propio del panel, no el `confirm` del navegador. */}
      <Modal
        opened={confirmarSalida}
        onClose={() => setConfirmarSalida(false)}
        title="¿Salir sin guardar?"
        centered
      >
        <Text size="sm" mb="md">
          Tiene cambios sin guardar. Si vuelve al listado, se pierden.
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={() => setConfirmarSalida(false)}>
            Seguir editando
          </Button>
          <Button color="red" onClick={() => router.push(`/${locale}/admin/propiedades`)}>
            Salir sin guardar
          </Button>
        </Group>
      </Modal>
    </form>
  );
}
