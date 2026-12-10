'use client';

import Link from 'next/link';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Button, Group, Loader, Text } from '@mantine/core';
import { InmuebleForm } from '@/components/admin/InmuebleForm';
import { obtenerInmuebleAdmin } from '@/lib/admin-propiedades';
import { mensajeCarga } from '@/lib/mensajes-panel';
import { CONSULTA_EDITOR, clienteAdmin } from '@/lib/admin-query-client';
import { ApiError } from '@/lib/api-error';

interface EditarInmuebleProps {
  readonly locale: string;
  readonly id: string;
}

function Cargador({ locale, id }: EditarInmuebleProps) {
  const consulta = useQuery({
    queryKey: ['admin', 'inmueble', id],
    queryFn: () => obtenerInmuebleAdmin(id),
    ...CONSULTA_EDITOR,
  });
  const volver = (
    <Button component={Link} href={`/${locale}/admin/propiedades`} variant="default" size="xs">
      Volver a inmuebles
    </Button>
  );

  // Se espera la carga hecha al abrir: una copia anterior traería un `updatedAt` viejo y el
  // guardado terminaría en conflicto (409).
  if (consulta.isPending || (!consulta.isFetchedAfterMount && !consulta.isError)) {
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
          {mensajeCarga(consulta.error, 'No se pudo cargar el inmueble.')}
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
  return (
    <QueryClientProvider client={clienteAdmin()}>
      <Cargador {...props} />
    </QueryClientProvider>
  );
}
