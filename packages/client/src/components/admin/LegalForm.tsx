'use client';

import { useState } from 'react';
import { useForm } from '@mantine/form';
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Fieldset,
  Group,
  Switch,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { PlusIcon } from '@phosphor-icons/react/ssr';
import {
  aCuerpoLegal,
  desdeLegal,
  guardarLegal,
  pendientesLegal,
  validarLegal,
  type FormLegal,
} from '@/lib/admin-paginas';
import { mover, nuevoId } from '@/lib/admin-nosotros';
import { invalidarPanel } from '@/lib/admin-query-client';
import { mensajeGuardado } from '@/lib/mensajes-panel';
import type { ContenidoLegal, DocumentoLegal } from '@/lib/textos-legales';
import { BotonesOrden } from './BotonesOrden';
import { useEnLinea } from './useEnLinea';
import styles from './NosotrosForm.module.css';

interface LegalFormProps {
  readonly documento: DocumentoLegal;
  readonly nombre: string;
  readonly texto: ContenidoLegal;
  readonly rutaPublica: string;
}

/** Editor de un texto legal (US4.6), solo en español: el inglés lo traduce el backend al guardar. */
export function LegalForm({ documento, nombre, texto, rutaPublica }: LegalFormProps) {
  const enLinea = useEnLinea(); // AC7.5.6
  const [original, setOriginal] = useState(texto);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState<number | null>(null);

  const form = useForm<FormLegal>({
    mode: 'controlled',
    initialValues: desdeLegal(texto),
    validate: (valores) => validarLegal(valores),
  });
  const v = form.getValues();
  const quitarAviso = () => setPendientes(null);

  const guardar = form.onSubmit(async (valores) => {
    setError(null);
    setPendientes(null);
    if (!enLinea) {
      setError('Sin conexión: lo escrito se conserva. Guarde cuando vuelva la conexión.');
      return;
    }
    setGuardando(true);
    try {
      const guardado = await guardarLegal(documento, aCuerpoLegal(valores, original));
      setOriginal(guardado);
      setPendientes(pendientesLegal(guardado));
    } catch (e) {
      setError(mensajeGuardado(e, 'este texto'));
    } finally {
      setGuardando(false);
      void invalidarPanel({ soloInactivas: true }); // AC7.4.6
    }
  });

  return (
    <form onSubmit={guardar} noValidate className={styles.formulario} onChange={quitarAviso}>
      <div>
        <Title order={1} className={styles.titulo}>
          {nombre}
        </Title>
        <Text c="dimmed" size="sm">
          Escriba en español. El inglés se traduce automáticamente al guardar.{' '}
          <Anchor href={rutaPublica} target="_blank" rel="noopener" size="sm">
            Ver en el sitio
          </Anchor>
        </Text>
      </div>

      <Fieldset legend="Aviso de borrador">
        <Switch
          label="Mostrar el aviso de borrador"
          description="Informa que el texto está pendiente de revisión jurídica. Apáguelo cuando su abogado lo apruebe."
          {...form.getInputProps('borrador', { type: 'checkbox' })}
        />
      </Fieldset>

      <Fieldset legend="Introducción">
        <Textarea
          aria-label="Introducción"
          autosize
          minRows={3}
          {...form.getInputProps('introduccion')}
        />
      </Fieldset>

      <Fieldset legend="Puntos del texto">
        <div className={styles.pila}>
          <Text size="sm" c="dimmed">
            Deje una línea en blanco entre párrafos. Para una lista, empiece cada línea con un guion
            y un espacio.
          </Text>
          {v.secciones.map((s, i) => (
            <div key={s.id} className={styles.elemento}>
              <Group justify="space-between" wrap="nowrap" gap="xs">
                <Badge variant="light" color="gray">
                  Punto {i + 1}
                </Badge>
                <BotonesOrden
                  que="punto"
                  i={i}
                  total={v.secciones.length}
                  onMover={(paso) => {
                    quitarAviso();
                    form.setFieldValue('secciones', mover(v.secciones, i, paso));
                  }}
                  onEliminar={
                    v.secciones.length > 1
                      ? () => {
                          quitarAviso();
                          form.removeListItem('secciones', i);
                        }
                      : undefined
                  }
                />
              </Group>
              <TextInput
                label="Título"
                description="Con su número, como se verá en la página. Puede quedar vacío."
                {...form.getInputProps(`secciones.${i}.titulo`)}
              />
              <Textarea
                label="Texto"
                withAsterisk
                autosize
                minRows={3}
                {...form.getInputProps(`secciones.${i}.cuerpo`)}
              />
            </div>
          ))}
          <Button
            variant="default"
            leftSection={<PlusIcon size={16} aria-hidden />}
            onClick={() => {
              quitarAviso();
              form.insertListItem('secciones', { id: nuevoId('seccion'), titulo: '', cuerpo: '' });
            }}
          >
            Agregar punto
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
            ? 'Cambios guardados y publicados. La traducción al inglés quedó pendiente: vuelva a guardar en unos minutos.'
            : 'Cambios guardados y publicados en español e inglés.'}
        </Alert>
      )}

      <div className={styles.acciones}>
        <Button type="submit" loading={guardando} disabled={!enLinea} size="md">
          Guardar y publicar
        </Button>
      </div>
    </form>
  );
}
