'use client';

import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Button, Group, Loader, Text } from '@mantine/core';
import { NosotrosForm } from '@/components/admin/NosotrosForm';
import { obtenerNosotrosAdmin } from '@/lib/admin-nosotros';
import { mensajeCarga } from '@/lib/mensajes-panel';
import { CONSULTA_EDITOR, clienteAdmin } from '@/lib/admin-query-client';

function Cargador() {
  const consulta = useQuery({
    queryKey: ['admin', 'nosotros'],
    queryFn: obtenerNosotrosAdmin,
    ...CONSULTA_EDITOR,
  });

  // Se espera la carga hecha al abrir: una copia anterior traería un `updatedAt` viejo y el
  // guardado terminaría en conflicto (409).
  if (consulta.isPending || (!consulta.isFetchedAfterMount && !consulta.isError)) {
    return (
      <Group gap="sm" py="lg">
        <Loader size="sm" />
        <Text>Cargando Nosotros…</Text>
      </Group>
    );
  }
  if (consulta.isError) {
    return (
      <Alert color="red" variant="light" role="alert" title="Error">
        <Text size="sm" mb="sm">
          {mensajeCarga(consulta.error, 'No se pudo cargar la página Nosotros.')}
        </Text>
        <Button size="xs" variant="default" onClick={() => void consulta.refetch()}>
          Reintentar
        </Button>
      </Alert>
    );
  }
  return <NosotrosForm about={consulta.data} />;
}

/** Página `/admin/nosotros` (US4.5): carga el documento y muestra el editor. */
export function EditarNosotros() {
  return (
    <QueryClientProvider client={clienteAdmin()}>
      <Cargador />
    </QueryClientProvider>
  );
}
