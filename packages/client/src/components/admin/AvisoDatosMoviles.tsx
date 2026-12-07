'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Button, Group, Modal, Text } from '@mantine/core';
import {
  MAX_SUBIDAS_CON_DATOS,
  entornoDelNavegador,
  puedeSerDatosMoviles,
} from '@/lib/datos-moviles';

interface Pendiente {
  readonly archivos: readonly File[];
  readonly enviar: (archivos: readonly File[]) => void;
}

interface AvisoDatosMoviles {
  /** Sube directo, o primero pregunta si son más de 2 y puede haber datos móviles. */
  readonly filtrar: (
    archivos: readonly File[],
    enviar: (archivos: readonly File[]) => void,
  ) => void;
  readonly aviso: ReactNode;
}

/**
 * Aviso al elegir más de 2 fotos desde el celular con datos móviles (US7.5): ofrece subir solo 2 o,
 * si en realidad hay wifi, todas. Si elige wifi no se vuelve a preguntar mientras siga en el editor.
 * Cerrar el aviso no sube nada.
 */
export function useAvisoDatosMoviles(cosas: 'fotos' | 'panorámicas'): AvisoDatosMoviles {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  // Aparte de `pendiente`: mientras el aviso se desvanece al cerrar, el texto conserva la cantidad.
  const [total, setTotal] = useState(0);
  const hayWifi = useRef(false);

  const filtrar: AvisoDatosMoviles['filtrar'] = (archivos, enviar) => {
    if (
      archivos.length <= MAX_SUBIDAS_CON_DATOS ||
      hayWifi.current ||
      !puedeSerDatosMoviles(entornoDelNavegador())
    ) {
      enviar(archivos);
      return;
    }
    setTotal(archivos.length);
    setPendiente({ archivos, enviar });
  };

  const responder = (todas: boolean) => {
    if (!pendiente) return;
    if (todas) hayWifi.current = true;
    pendiente.enviar(
      todas ? pendiente.archivos : pendiente.archivos.slice(0, MAX_SUBIDAS_CON_DATOS),
    );
    setPendiente(null);
  };

  const aviso = (
    <Modal
      opened={pendiente !== null}
      onClose={() => setPendiente(null)}
      title="¿Está usando datos móviles?"
      centered
    >
      <Text size="sm" mb="sm">
        Eligió {total} {cosas}. Con datos móviles, suba máximo {MAX_SUBIDAS_CON_DATOS} a la vez para
        disfrutar de la mejor experiencia: cada una termina antes y, si la señal se corta, se pierde
        menos.
      </Text>
      <Text size="sm" mb="md">
        Si sube solo {MAX_SUBIDAS_CON_DATOS}, después puede elegir las siguientes.
      </Text>
      <Group justify="flex-end" gap="sm">
        <Button variant="default" onClick={() => responder(true)}>
          Estoy en wifi: subir las {total}
        </Button>
        <Button onClick={() => responder(false)}>Subir solo {MAX_SUBIDAS_CON_DATOS}</Button>
      </Group>
    </Modal>
  );

  return { filtrar, aviso };
}
