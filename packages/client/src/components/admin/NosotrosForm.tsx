'use client';

import { useState } from 'react';
import { useForm } from '@mantine/form';
import {
  Alert,
  Badge,
  Button,
  Fieldset,
  Group,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { PlusIcon } from '@phosphor-icons/react/ssr';
import {
  MAX_EXTRACTO,
  aCuerpoNosotros,
  desdeAbout,
  guardarNosotros,
  mover,
  nuevoId,
  traduccionesPendientes,
  validarNosotros,
  type AboutAdmin,
  type FormNosotros,
} from '@/lib/admin-nosotros';
import { mensajeGuardado } from '@/lib/mensajes-panel';
import { invalidarPanel } from '@/lib/admin-query-client';
import { BotonesOrden } from './BotonesOrden';
import { FotoIntegrante } from './FotoIntegrante';
import { useEnLinea } from './useEnLinea';
import styles from './NosotrosForm.module.css';

interface NosotrosFormProps {
  readonly about: AboutAdmin;
}

/**
 * Editor de la página Nosotros (US4.5), solo en español: el inglés lo genera el backend al
 * guardar (AC4.5.4). Secciones y equipo se agregan, editan, quitan y reordenan (AC4.5.1).
 */
export function NosotrosForm({ about }: NosotrosFormProps) {
  const enLinea = useEnLinea(); // AC7.5.6
  // Documento que el backend conoce: base del PUT (inglés previo) y de la concurrencia (AC4.5.5).
  const [original, setOriginal] = useState(about);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState<number | null>(null);

  const form = useForm<FormNosotros>({
    mode: 'controlled',
    initialValues: desdeAbout(about),
    validate: (valores) => validarNosotros(valores),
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
      const guardado = await guardarNosotros(
        aCuerpoNosotros(valores, original),
        original.updatedAt,
      );
      setOriginal(guardado);
      setPendientes(traduccionesPendientes(guardado));
    } catch (e) {
      setError(mensajeGuardado(e, 'Nosotros'));
    } finally {
      setGuardando(false);
      void invalidarPanel({ soloInactivas: true }); // AC7.4.6
    }
  });

  const quitarAviso = () => setPendientes(null);

  return (
    <form onSubmit={guardar} noValidate className={styles.formulario} onChange={quitarAviso}>
      <div>
        <Title order={1} className={styles.titulo}>
          Nosotros
        </Title>
        <Text c="dimmed" size="sm">
          Escriba en español. El inglés se traduce automáticamente al guardar.
        </Text>
      </div>

      <Fieldset legend="Página">
        <div className={styles.pila}>
          <TextInput label="Título" withAsterisk {...form.getInputProps('titulo')} />
          <Textarea
            label="Extracto"
            description="Se muestra en la portada, en el bloque Nosotros."
            withAsterisk
            autosize
            minRows={3}
            {...form.getInputProps('extracto')}
          />
          <Text
            size="xs"
            c={v.extracto.length > MAX_EXTRACTO ? 'red' : 'dimmed'}
            aria-live="polite"
            className={styles.contador}
          >
            {v.extracto.length} / {MAX_EXTRACTO} caracteres
          </Text>
        </div>
      </Fieldset>

      <Fieldset legend="Secciones">
        <div className={styles.pila}>
          {v.secciones.length === 0 && (
            <Text size="sm" c="dimmed">
              No hay secciones. Agregue la primera (por ejemplo, Misión o Visión).
            </Text>
          )}
          {v.secciones.map((s, i) => (
            <div key={s.id} className={styles.elemento}>
              <Group justify="space-between" wrap="nowrap" gap="xs">
                <Badge variant="light" color="gray">
                  Sección {i + 1}
                </Badge>
                <BotonesOrden
                  que="sección"
                  i={i}
                  total={v.secciones.length}
                  onMover={(paso) => form.setFieldValue('secciones', mover(v.secciones, i, paso))}
                  onEliminar={() => form.removeListItem('secciones', i)}
                />
              </Group>
              <TextInput
                label="Título de la sección"
                withAsterisk
                {...form.getInputProps(`secciones.${i}.titulo`)}
              />
              <Textarea
                label="Texto"
                description="Texto plano. Deje una línea en blanco entre párrafos."
                withAsterisk
                autosize
                minRows={4}
                {...form.getInputProps(`secciones.${i}.cuerpo`)}
              />
            </div>
          ))}
          <Button
            variant="default"
            leftSection={<PlusIcon size={16} aria-hidden />}
            onClick={() =>
              form.insertListItem('secciones', { id: nuevoId('seccion'), titulo: '', cuerpo: '' })
            }
          >
            Agregar sección
          </Button>
        </div>
      </Fieldset>

      <Fieldset legend="Equipo">
        <div className={styles.pila}>
          {v.equipo.length === 0 && (
            <Text size="sm" c="dimmed">
              No hay integrantes. Si no agrega ninguno, la página no muestra el bloque de equipo.
            </Text>
          )}
          {v.equipo.map((p, i) => (
            <div key={p.id} className={styles.elemento}>
              <Group justify="space-between" wrap="nowrap" gap="xs">
                <Badge variant="light" color="gray">
                  Integrante {i + 1}
                </Badge>
                <BotonesOrden
                  que="integrante"
                  i={i}
                  total={v.equipo.length}
                  onMover={(paso) => form.setFieldValue('equipo', mover(v.equipo, i, paso))}
                  onEliminar={() => form.removeListItem('equipo', i)}
                />
              </Group>
              <TextInput
                label="Nombre"
                withAsterisk
                {...form.getInputProps(`equipo.${i}.nombre`)}
              />
              <TextInput label="Cargo" withAsterisk {...form.getInputProps(`equipo.${i}.cargo`)} />
              <FotoIntegrante
                foto={p.foto}
                nombre={p.nombre}
                onCambio={(foto) => form.setFieldValue(`equipo.${i}.foto`, foto)}
              />
              <Textarea
                label="Descripción"
                description="Opcional."
                autosize
                minRows={2}
                {...form.getInputProps(`equipo.${i}.descripcion`)}
              />
            </div>
          ))}
          <Button
            variant="default"
            leftSection={<PlusIcon size={16} aria-hidden />}
            onClick={() =>
              form.insertListItem('equipo', {
                id: nuevoId('integrante'),
                nombre: '',
                cargo: '',
                descripcion: '',
              })
            }
          >
            Agregar integrante
          </Button>
        </div>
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
          Guardar
        </Button>
      </div>
    </form>
  );
}
