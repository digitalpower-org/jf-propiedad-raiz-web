'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Button, Group, Loader, Text } from '@mantine/core';
import { NosotrosForm } from '@/components/admin/NosotrosForm';
import { obtenerNosotrosAdmin } from '@/lib/admin-nosotros';

function Cargador() {
  const consulta = useQuery({ queryKey: ['admin', 'nosotros'], queryFn: obtenerNosotrosAdmin });

  if (consulta.isPending) {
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
          No se pudo cargar la página Nosotros.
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
  const [cliente] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={cliente}>
      <Cargador />
    </QueryClientProvider>
  );
}
