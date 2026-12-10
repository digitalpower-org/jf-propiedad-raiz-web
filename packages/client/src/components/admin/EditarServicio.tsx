'use client';

import Link from 'next/link';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Button, Group, Loader, Text } from '@mantine/core';
import { ServicioForm } from '@/components/admin/ServicioForm';
import { obtenerServicioAdmin } from '@/lib/admin-servicios';
import { mensajeCarga } from '@/lib/mensajes-panel';
import { CONSULTA_EDITOR, clienteAdmin } from '@/lib/admin-query-client';
import { ApiError } from '@/lib/api-error';

interface EditarServicioProps {
  readonly locale: string;
  readonly id: string;
}

function Cargador({ locale, id }: EditarServicioProps) {
  const consulta = useQuery({
    queryKey: ['admin', 'servicio', id],
    queryFn: () => obtenerServicioAdmin(id),
    ...CONSULTA_EDITOR,
  });
  const volver = (
    <Button component={Link} href={`/${locale}/admin/servicios`} variant="default" size="xs">
      Volver a servicios
    </Button>
  );

  // Se espera la carga hecha al abrir: una copia anterior traería un `updatedAt` viejo y el
  // guardado terminaría en conflicto (409).
  if (consulta.isPending || (!consulta.isFetchedAfterMount && !consulta.isError)) {
    return (
      <Group gap="sm" py="lg">
        <Loader size="sm" />
        <Text>Cargando servicio…</Text>
      </Group>
    );
  }
  if (consulta.isError) {
    if (consulta.error instanceof ApiError && consulta.error.status === 404) {
      return (
        <Alert color="gray" variant="light" title="No encontrado">
          <Text size="sm" mb="sm">
            Este servicio no existe o fue eliminado.
          </Text>
          {volver}
        </Alert>
      );
    }
    return (
      <Alert color="red" variant="light" role="alert" title="Error">
        <Text size="sm" mb="sm">
          {mensajeCarga(consulta.error, 'No se pudo cargar el servicio.')}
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
  return <ServicioForm locale={locale} servicio={consulta.data} />;
}

/** Página de edición: carga el servicio (también oculto) y muestra el formulario. */
export function EditarServicio(props: EditarServicioProps) {
  return (
    <QueryClientProvider client={clienteAdmin()}>
      <Cargador {...props} />
    </QueryClientProvider>
  );
}
