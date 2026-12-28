'use client';

import type { ReactNode } from 'react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Button, Group, Loader, Text } from '@mantine/core';
import { mensajeCarga } from '@/lib/mensajes-panel';
import { CONSULTA_EDITOR, clienteAdmin } from '@/lib/admin-query-client';

interface CargarEditorProps<T> {
  /** Lo que se carga: «Nosotros», «las empresas aliadas»… */
  readonly que: string;
  readonly clave: readonly string[];
  readonly leer: () => Promise<T>;
  readonly children: (datos: T) => ReactNode;
}

function Cargador<T>({ que, clave, leer, children }: CargarEditorProps<T>) {
  const consulta = useQuery({ queryKey: ['admin', ...clave], queryFn: leer, ...CONSULTA_EDITOR });

  // Se espera la carga hecha al abrir: una copia anterior traería un `updatedAt` viejo y el
  // guardado terminaría en conflicto (409).
  if (consulta.isPending || (!consulta.isFetchedAfterMount && !consulta.isError)) {
    return (
      <Group gap="sm" py="lg">
        <Loader size="sm" />
        <Text>Cargando {que}…</Text>
      </Group>
    );
  }
  if (consulta.isError) {
    return (
      <Alert color="red" variant="light" role="alert" title="Error">
        <Text size="sm" mb="sm">
          {mensajeCarga(consulta.error, `No se pudo cargar ${que}.`)}
        </Text>
        <Button size="xs" variant="default" onClick={() => void consulta.refetch()}>
          Reintentar
        </Button>
      </Alert>
    );
  }
  return children(consulta.data);
}

/** Carga un documento único del panel y, cuando llega, muestra su editor. */
export function CargarEditor<T>(props: CargarEditorProps<T>) {
  return (
    <QueryClientProvider client={clienteAdmin()}>
      <Cargador {...props} />
    </QueryClientProvider>
  );
}
