'use client';

import { useState } from 'react';
import { useForm } from '@mantine/form';
import { Alert, Badge, Button, Fieldset, Group, Text, TextInput, Title } from '@mantine/core';
import { PlusIcon } from '@phosphor-icons/react/ssr';
import {
  aCuerpoAliados,
  desdeAliados,
  guardarAliados,
  validarAliados,
  type AliadosAdmin,
  type FormAliados,
} from '@/lib/admin-paginas';
import { mover, nuevoId } from '@/lib/admin-nosotros';
import { invalidarPanel } from '@/lib/admin-query-client';
import { mensajeGuardado } from '@/lib/mensajes-panel';
import { BotonesOrden } from './BotonesOrden';
import { FotoIntegrante } from './FotoIntegrante';
import { useEnLinea } from './useEnLinea';
import styles from './NosotrosForm.module.css';

/** Editor de las empresas aliadas de la portada (US4.7). Sin empresas, la sección no se muestra. */
export function AliadosForm({ aliados }: { readonly aliados: AliadosAdmin }) {
  const enLinea = useEnLinea(); // AC7.5.6
  const [updatedAt, setUpdatedAt] = useState(aliados.updatedAt);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const form = useForm<FormAliados>({
    mode: 'controlled',
    initialValues: desdeAliados(aliados),
    validate: (valores) => validarAliados(valores),
  });
  const { empresas } = form.getValues();
  const quitarAviso = () => setAviso(null);

  const guardar = form.onSubmit(async (valores) => {
    setError(null);
    quitarAviso();
    if (!enLinea) {
      setError('Sin conexión: lo escrito se conserva. Guarde cuando vuelva la conexión.');
      return;
    }
    setGuardando(true);
    try {
      const guardado = await guardarAliados(aCuerpoAliados(valores, updatedAt));
      setUpdatedAt(guardado.updatedAt);
      form.setValues(desdeAliados(guardado));
      setAviso(
        guardado.empresas.length > 0
          ? 'Cambios guardados. La portada ya muestra estas empresas.'
          : 'Cambios guardados. Sin empresas, la portada no muestra la sección.',
      );
    } catch (e) {
      setError(mensajeGuardado(e, 'las empresas aliadas'));
    } finally {
      setGuardando(false);
      void invalidarPanel({ soloInactivas: true }); // AC7.4.6
    }
  });

  return (
    <form onSubmit={guardar} noValidate className={styles.formulario} onChange={quitarAviso}>
      <div>
        <Title order={1} className={styles.titulo}>
          Empresas aliadas
        </Title>
        <Text c="dimmed" size="sm">
          Se muestran al final de la portada, en este orden. Si no hay ninguna, la sección no
          aparece.
        </Text>
      </div>

      <Fieldset legend="Empresas">
        <div className={styles.pila}>
          {empresas.length === 0 && (
            <Text size="sm" c="dimmed">
              No hay empresas aliadas. Agregue la primera.
            </Text>
          )}
          {empresas.map((e, i) => (
            <div key={e.id} className={styles.elemento}>
              <Group justify="space-between" wrap="nowrap" gap="xs">
                <Badge variant="light" color="gray">
                  Empresa {i + 1}
                </Badge>
                <BotonesOrden
                  que="empresa"
                  i={i}
                  total={empresas.length}
                  onMover={(paso) => {
                    quitarAviso();
                    form.setFieldValue('empresas', mover(empresas, i, paso));
                  }}
                  onEliminar={() => {
                    quitarAviso();
                    form.removeListItem('empresas', i);
                  }}
                />
              </Group>
              <TextInput
                label="Nombre"
                withAsterisk
                maxLength={80}
                {...form.getInputProps(`empresas.${i}.nombre`)}
              />
              <FotoIntegrante
                variante="logo"
                foto={e.logo}
                nombre={e.nombre}
                onCambio={(logo) => {
                  quitarAviso();
                  form.setFieldValue(`empresas.${i}.logo`, logo);
                }}
              />
              <TextInput
                label="Página web"
                description="Opcional. Al tocar el logo se abre esta página."
                placeholder="www.empresa.com"
                inputMode="url"
                {...form.getInputProps(`empresas.${i}.enlace`)}
              />
            </div>
          ))}
          <Button
            variant="default"
            leftSection={<PlusIcon size={16} aria-hidden />}
            onClick={() => {
              quitarAviso();
              form.insertListItem('empresas', { id: nuevoId('empresa'), nombre: '', enlace: '' });
            }}
          >
            Agregar empresa
          </Button>
        </div>
      </Fieldset>

      {error && (
        <Alert color="red" variant="light" role="alert">
          {error}
        </Alert>
      )}
      {aviso && (
        <Alert color="myGreen" variant="light" role="status">
          {aviso}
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
