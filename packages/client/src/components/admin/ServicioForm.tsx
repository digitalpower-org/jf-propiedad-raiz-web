'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from '@mantine/form';
import {
  Alert,
  Badge,
  Button,
  Fieldset,
  Group,
  Modal,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { ArrowLeftIcon } from '@phosphor-icons/react/ssr';
import type { Service, Translatable } from '@jf/shared-types';
import {
  aCuerpoServicio,
  actualizarServicio,
  crearServicio,
  desdeServicio,
  eliminarServicio,
  estadoTraduccion,
  formularioServicioVacio,
  listarServiciosAdmin,
  ordenAlFinal,
  traduccionesPendientesServicio,
  validarServicio,
  type FormServicio,
} from '@/lib/admin-servicios';
import { ApiError } from '@/lib/api-error';
import { MENSAJE_GUARDADO_SIN_RESPUESTA, esTiempoAgotado } from '@/lib/mensajes-panel';
import { invalidarPanel } from '@/lib/admin-query-client';
import { FotosEditor } from '@/components/admin/FotosEditor';
import { useEnLinea } from '@/components/admin/useEnLinea';
import styles from './InmuebleForm.module.css';

const MENSAJE_CONFLICTO =
  'Otra persona guardó cambios en este servicio mientras usted editaba. Lo que escribió sigue aquí: ' +
  'copie lo que necesite, recargue la página y vuelva a aplicarlo.';

function mensajeDeError(error: unknown): string {
  if (esTiempoAgotado(error)) return MENSAJE_GUARDADO_SIN_RESPUESTA;
  if (error instanceof ApiError && error.status === 409) return MENSAJE_CONFLICTO;
  if (error instanceof ApiError && error.status === 422)
    return 'El servidor rechazó algunos datos. Revise los campos e intente de nuevo.';
  return 'No se pudo guardar. Revise su conexión e intente de nuevo.';
}

type CampoTexto = 'titulo' | 'resumen' | 'cuerpo';

interface ServicioFormProps {
  readonly locale: string;
  /** Sin servicio se crea uno nuevo; con servicio se edita. */
  readonly servicio?: Service;
}

/**
 * Editor de servicios del panel (US4.4): título, resumen y cuerpo solo en español (AC4.4.7), con
 * el estado de la traducción al inglés de cada campo (AC0.5.11), y galería de obras con el flujo
 * de fotos de los inmuebles (AC4.4.6). Un servicio nuevo queda oculto (AC4.4.1).
 */
export function ServicioForm({ locale, servicio }: ServicioFormProps) {
  const router = useRouter();
  const enLinea = useEnLinea(); // AC7.5.6
  const editando = servicio !== undefined;
  const listado = `/${locale}/admin/servicios`;
  // Versión que el backend conoce; se envía en cada PUT para detectar conflictos.
  const [guardadoBase, setGuardadoBase] = useState(servicio);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState<number | null>(null);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);

  const form = useForm<FormServicio>({
    mode: 'controlled',
    initialValues: servicio ? desdeServicio(servicio) : formularioServicioVacio(),
    validate: (valores) => validarServicio(valores),
  });
  const v = form.getValues();

  const guardar = form.onSubmit(async (valores) => {
    setError(null);
    setPendientes(null);
    if (!enLinea) {
      setError('Sin conexión: lo escrito se conserva. Guarde cuando vuelva la conexión.');
      return;
    }
    setGuardando(true);
    try {
      if (!guardadoBase) {
        // Nuevo: va al final de la lista pública (AC4.4.3) y queda oculto (AC4.4.1).
        const orden = ordenAlFinal(await listarServiciosAdmin());
        const creado = await crearServicio(aCuerpoServicio(valores, orden));
        router.push(`${listado}/${creado.id}`);
        return;
      }
      const actualizado = await actualizarServicio(
        guardadoBase.id,
        aCuerpoServicio(valores),
        guardadoBase.updatedAt,
      );
      setGuardadoBase(actualizado);
      const guardados = desdeServicio(actualizado);
      form.setValues(guardados);
      form.resetDirty(guardados);
      setPendientes(traduccionesPendientesServicio(actualizado));
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
      // AC7.4.6: lo guardado deja viejas las listas del panel; el editor ya tiene lo nuevo.
      void invalidarPanel({ soloInactivas: true });
    }
  });

  const eliminar = async () => {
    if (!guardadoBase) return;
    setEliminando(true);
    setErrorEliminar(null);
    try {
      await eliminarServicio(guardadoBase.id);
      void invalidarPanel({ soloInactivas: true });
      router.push(listado);
    } catch {
      setErrorEliminar('No se pudo eliminar el servicio. Intente de nuevo.');
      setEliminando(false);
    }
  };

  /** Estado del inglés de un campo ya guardado; si el español cambió, se traducirá al guardar. */
  const traduccion = (campo: CampoTexto) => {
    if (!guardadoBase) return 'Inglés: se traduce automáticamente al guardar.';
    const guardado: Translatable = guardadoBase[campo];
    if (v[campo].trim() !== guardado.es.trim()) return 'Inglés: se actualizará al guardar.';
    return `Inglés: ${estadoTraduccion(guardado)}.`;
  };

  const activo = guardadoBase?.status === 'ACTIVE';

  return (
    <form onSubmit={guardar} noValidate className={styles.formulario}>
      <Button
        component={Link}
        href={listado}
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
        Volver a servicios
      </Button>

      <div>
        <Title order={1} className={styles.titulo}>
          {editando ? 'Editar servicio' : 'Nuevo servicio'}
        </Title>
        {guardadoBase && (
          <Group gap="xs" mt={4}>
            <Badge variant="light" color={activo ? 'myGreen' : 'gray'}>
              {activo ? 'Activo' : 'Oculto'}
            </Badge>
            <Text size="xs" c="dimmed">
              /servicios/{guardadoBase.slug}
            </Text>
          </Group>
        )}
        {!editando && (
          <Text size="sm" c="dimmed" mt={4}>
            Se guarda oculto. Actívelo desde la lista de servicios cuando esté listo.
          </Text>
        )}
      </div>

      <Fieldset legend="Textos (en español)">
        <div className={styles.pila}>
          <TextInput
            label="Título"
            withAsterisk
            description={traduccion('titulo')}
            {...form.getInputProps('titulo')}
          />
          <Textarea
            label="Resumen"
            withAsterisk
            description={`Se muestra en la lista de servicios. ${traduccion('resumen')}`}
            autosize
            minRows={2}
            {...form.getInputProps('resumen')}
          />
          <Textarea
            label="Descripción"
            withAsterisk
            description={`Texto sin formato: separe los párrafos con una línea en blanco. ${traduccion('cuerpo')}`}
            autosize
            minRows={6}
            {...form.getInputProps('cuerpo')}
          />
        </div>
      </Fieldset>

      <Fieldset legend="Galería de obras">
        <FotosEditor fotos={v.fotos} onChange={(fotos) => form.setFieldValue('fotos', fotos)} />
      </Fieldset>

      {error && (
        <Alert color="red" variant="light" role="alert">
          {error}
        </Alert>
      )}
      {pendientes !== null && (
        <Alert color={pendientes > 0 ? 'yellow' : 'myGreen'} variant="light" role="status">
          {pendientes > 0
            ? `Cambios guardados. Traducción al inglés: Pendiente en ${pendientes} ${
                pendientes === 1 ? 'campo' : 'campos'
              }; se reintentará al volver a guardar.`
            : 'Cambios guardados. Traducción al inglés: Actualizada.'}
        </Alert>
      )}

      <div className={styles.acciones}>
        <Button type="submit" loading={guardando} disabled={!enLinea} size="md">
          {editando ? 'Guardar' : 'Crear servicio'}
        </Button>
        {editando && (
          <Button
            variant="subtle"
            color="red"
            disabled={!enLinea}
            onClick={() => {
              setErrorEliminar(null);
              setConfirmarEliminar(true);
            }}
          >
            Eliminar servicio
          </Button>
        )}
      </div>

      {/* Modales propios del panel, no los diálogos del navegador. */}
      <Modal
        opened={confirmarSalida}
        onClose={() => setConfirmarSalida(false)}
        title="¿Salir sin guardar?"
        centered
      >
        <Text size="sm" mb="md">
          Tiene cambios sin guardar. Si vuelve a la lista, se pierden.
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={() => setConfirmarSalida(false)}>
            Seguir editando
          </Button>
          <Button color="red" onClick={() => router.push(listado)}>
            Salir sin guardar
          </Button>
        </Group>
      </Modal>

      {guardadoBase && (
        <Modal
          opened={confirmarEliminar}
          onClose={() => setConfirmarEliminar(false)}
          title={`¿Eliminar «${guardadoBase.titulo.es}»?`}
          centered
        >
          <Text size="sm" mb="md">
            El servicio dejará de aparecer en el sitio y en el panel.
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
    </form>
  );
}
