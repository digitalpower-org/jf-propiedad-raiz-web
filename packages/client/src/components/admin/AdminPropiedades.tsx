'use client';

import { useState } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Alert, Badge, Button, Group, Loader, Table, Text, Title } from '@mantine/core';
import {
  activarInmueble,
  listarInmueblesAdmin,
  ocultarInmueble,
  type InmuebleAdmin,
  type OperacionInmueble,
} from '@/lib/admin-propiedades';
import styles from './AdminPropiedades.module.css';

const OPERACION: Record<OperacionInmueble, string> = {
  VENTA: 'Venta',
  ALQUILER: 'Alquiler',
  PROYECTO_SOBRE_PLANOS: 'Proyecto',
};

const CLAVE = ['admin', 'inmuebles'] as const;

function ListaInmuebles() {
  const queryClient = useQueryClient();
  const lista = useQuery({ queryKey: CLAVE, queryFn: listarInmueblesAdmin });
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const cambio = useMutation({
    mutationFn: (inmueble: InmuebleAdmin) =>
      inmueble.status === 'ACTIVE' ? ocultarInmueble(inmueble.id) : activarInmueble(inmueble.id),
    onMutate: () => setErrorAccion(null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE }),
    onError: (_error, inmueble) =>
      setErrorAccion(
        `No se pudo ${inmueble.status === 'ACTIVE' ? 'ocultar' : 'activar'} ${inmueble.codigo}. Intente de nuevo.`,
      ),
  });
  const enCurso = cambio.isPending ? cambio.variables?.id : undefined;
  const items = lista.data ?? [];

  return (
    <div className={styles.contenido}>
      <Title order={1} className={styles.titulo}>
        Inmuebles
      </Title>

      {lista.isPending && (
        <Group gap="sm" py="lg">
          <Loader size="sm" />
          <Text>Cargando inmuebles…</Text>
        </Group>
      )}

      {lista.isError && (
        <Alert color="red" variant="light" role="alert" title="Error">
          <Text size="sm" mb="sm">
            No se pudieron cargar los inmuebles.
          </Text>
          <Button size="xs" variant="default" onClick={() => void lista.refetch()}>
            Reintentar
          </Button>
        </Alert>
      )}

      {errorAccion && (
        <Alert color="red" variant="light" role="alert" mb="md">
          {errorAccion}
        </Alert>
      )}

      {lista.isSuccess && items.length === 0 && (
        <Text c="dimmed" py="lg">
          Aún no hay inmuebles.
        </Text>
      )}

      {lista.isSuccess && items.length > 0 && (
        <Table className={styles.tabla} verticalSpacing="sm" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Código</Table.Th>
              <Table.Th>Título</Table.Th>
              <Table.Th>Operación</Table.Th>
              <Table.Th>Estado</Table.Th>
              <Table.Th>
                <span className={styles.soloLectores}>Acciones</span>
              </Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((inmueble) => {
              const activo = inmueble.status === 'ACTIVE';
              return (
                <Table.Tr key={inmueble.id}>
                  <Table.Td data-label="Código" className={styles.codigo}>
                    {inmueble.codigo}
                  </Table.Td>
                  <Table.Td data-label="Título">{inmueble.titulo.es}</Table.Td>
                  <Table.Td data-label="Operación">{OPERACION[inmueble.operacion]}</Table.Td>
                  <Table.Td data-label="Estado">
                    <Badge variant="light" color={activo ? 'myGreen' : 'gray'}>
                      {activo ? 'Activo' : 'Oculto'}
                    </Badge>
                  </Table.Td>
                  <Table.Td className={styles.acciones}>
                    <Button
                      size="xs"
                      variant="default"
                      loading={enCurso === inmueble.id}
                      disabled={cambio.isPending && enCurso !== inmueble.id}
                      onClick={() => cambio.mutate(inmueble)}
                    >
                      {activo ? 'Ocultar' : 'Activar'}
                    </Button>
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      )}
    </div>
  );
}

/** Listado de inmuebles del panel (AC4.1.1): código, título, operación, estado; ocultar/activar. */
export function AdminPropiedades() {
  // Sin reintentos automáticos: el error se muestra enseguida con «Reintentar».
  const [cliente] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      }),
  );
  return (
    <QueryClientProvider client={cliente}>
      <ListaInmuebles />
    </QueryClientProvider>
  );
}
