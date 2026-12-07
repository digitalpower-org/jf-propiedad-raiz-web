'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Group, Text } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import type { FormInmueble } from '@/lib/admin-inmueble-form';
import {
  borrarBorrador,
  claveBorrador,
  guardarBorrador,
  leerBorrador,
  type Borrador,
} from '@/lib/borrador-inmueble';

/** Espera entre teclas antes de escribir el borrador. */
const ESPERA_MS = 600;

/**
 * Borrador local del editor (AC7.5.5). Al abrir el editor, si quedó un borrador distinto de lo
 * guardado, ofrece recuperarlo; mientras tanto no lo pisa. Después escribe lo no guardado y lo
 * quita cuando ya no hay cambios.
 */
export function useBorradorInmueble(
  form: UseFormReturnType<FormInmueble>,
  id: string | undefined,
  baseUpdatedAt: string,
) {
  const clave = claveBorrador(id);
  const [pendiente, setPendiente] = useState<Borrador | null>(null);
  const [listo, setListo] = useState(false);
  const valores = JSON.stringify(form.getValues());

  // Solo al abrir y en el navegador: `localStorage` no existe al renderizar en el servidor, así que
  // leerlo antes rompería la hidratación de «Nuevo inmueble».
  useEffect(() => {
    const inicial = form.getInitialValues();
    const borrador = leerBorrador(clave, inicial);
    if (borrador && JSON.stringify(borrador.valores) !== JSON.stringify(inicial)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única tras hidratar
      setPendiente(borrador);
    } else {
      setListo(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  useEffect(() => {
    if (!listo) return;
    if (!form.isDirty()) {
      borrarBorrador(clave);
      return;
    }
    const espera = setTimeout(
      () => guardarBorrador(clave, form.getValues(), baseUpdatedAt),
      ESPERA_MS,
    );
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valores, listo, clave, baseUpdatedAt]);

  const recuperar = () => {
    if (pendiente) form.setValues(pendiente.valores);
    setPendiente(null);
    setListo(true);
  };
  const descartar = () => {
    borrarBorrador(clave);
    setPendiente(null);
    setListo(true);
  };
  /** Tras guardar con éxito, el borrador ya no hace falta. */
  const limpiar = () => borrarBorrador(clave);

  return { pendiente, recuperar, descartar, limpiar };
}

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

/** Aviso para recuperar o descartar lo que no se guardó. */
export function AvisoBorrador({
  borrador,
  versionActual,
  onRecuperar,
  onDescartar,
}: {
  readonly borrador: Borrador;
  /** `updatedAt` del inmueble al abrir el editor. */
  readonly versionActual: string;
  readonly onRecuperar: () => void;
  readonly onDescartar: () => void;
}) {
  const cambioDespues = borrador.baseUpdatedAt !== '' && borrador.baseUpdatedAt !== versionActual;
  return (
    <Alert color="blue" variant="light" role="status" title="Hay cambios sin guardar">
      <Text size="sm" mb="sm">
        Del {fecha(borrador.guardadoEn)}, guardados solo en este navegador.
        {cambioDespues &&
          ' El inmueble se guardó después desde otro lugar: si los recupera, revíselos antes de guardar.'}
      </Text>
      <Group gap="sm">
        <Button size="xs" onClick={onRecuperar}>
          Recuperar cambios
        </Button>
        <Button size="xs" variant="default" onClick={onDescartar}>
          Descartar
        </Button>
      </Group>
    </Alert>
  );
}
