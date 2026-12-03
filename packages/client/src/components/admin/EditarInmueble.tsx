'use client';

import { useState } from 'react';
import Link from 'next/link';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Button, Group, Loader, Text } from '@mantine/core';
import { InmuebleForm } from '@/components/admin/InmuebleForm';
import { obtenerInmuebleAdmin } from '@/lib/admin-propiedades';
import { ApiError } from '@/lib/api-error';

interface EditarInmuebleProps {
  readonly locale: string;
  readonly id: string;
}

function Cargador({ locale, id }: EditarInmuebleProps) {
  const consulta = useQuery({
    queryKey: ['admin', 'inmueble', id],
    queryFn: () => obtenerInmuebleAdmin(id),
  });
  const volver = (
    <Button component={Link} href={`/${locale}/admin/propiedades`} variant="default" size="xs">
      Volver a inmuebles
    </Button>
  );

  if (consulta.isPending) {
    return (
      <Group gap="sm" py="lg">
        <Loader size="sm" />
        <Text>Cargando inmueble…</Text>
      </Group>
    );
  }
  if (consulta.isError) {
    if (consulta.error instanceof ApiError && consulta.error.status === 404) {
      return (
        <Alert color="gray" variant="light" title="No encontrado">
          <Text size="sm" mb="sm">
            Este inmueble no existe o fue eliminado.
          </Text>
          {volver}
        </Alert>
      );
    }
    return (
      <Alert color="red" variant="light" role="alert" title="Error">
        <Text size="sm" mb="sm">
          No se pudo cargar el inmueble.
        </Text>
        <Group gap="xs">
          <Button size="xs" variant="default" onClick={() => void consulta.refetch()}>
            Reintentar
          </Button>
          {volver}
        </Group>
      </Alert>
    );
  }
  return <InmuebleForm locale={locale} inmueble={consulta.data} />;
}

/** Página de edición: carga el inmueble (también oculto) y muestra el formulario. */
export function EditarInmueble(props: EditarInmuebleProps) {
  const [cliente] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={cliente}>
      <Cargador {...props} />
    </QueryClientProvider>
  );
}
