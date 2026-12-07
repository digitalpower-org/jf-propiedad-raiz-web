'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  Modal,
  Table,
  Text,
  Title,
  Tooltip,
} from '@mantine/core';
import { ArrowDownIcon, ArrowUpIcon } from '@phosphor-icons/react/ssr';
import {
  activarServicio,
  listarServiciosAdmin,
  moverServicio,
  ocultarServicio,
  reordenarServicios,
  type ServicioAdmin,
} from '@/lib/admin-servicios';
import styles from './AdminPropiedades.module.css';
import { useEnLinea } from './useEnLinea';

const CLAVE = ['admin', 'servicios'] as const;

function ListaServicios({ locale }: { readonly locale: string }) {
  const queryClient = useQueryClient();
  const lista = useQuery({ queryKey: CLAVE, queryFn: listarServiciosAdmin });
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [porOcultar, setPorOcultar] = useState<ServicioAdmin | null>(null);
  const items = lista.data ?? [];

  const cambio = useMutation({
    mutationFn: (servicio: ServicioAdmin) =>
      servicio.status === 'ACTIVE' ? ocultarServicio(servicio.id) : activarServicio(servicio.id),
    onMutate: () => setErrorAccion(null),
    onSuccess: () => {
      setPorOcultar(null);
      return queryClient.invalidateQueries({ queryKey: CLAVE });
    },
    onError: (_error, servicio) => {
      setPorOcultar(null);
      setErrorAccion(
        `No se pudo ${servicio.status === 'ACTIVE' ? 'ocultar' : 'activar'} «${servicio.titulo.es}». Intente de nuevo.`,
      );
    },
  });

  // El orden se guarda al momento (AC4.4.3); si falla, la lista vuelve a como estaba.
  const orden = useMutation({
    mutationFn: (nueva: readonly ServicioAdmin[]) => reordenarServicios(nueva.map((s) => s.id)),
    onMutate: (nueva) => {
      setErrorAccion(null);
      const anterior = queryClient.getQueryData<readonly ServicioAdmin[]>(CLAVE);
      queryClient.setQueryData(CLAVE, nueva);
      return { anterior };
    },
    onError: (_error, _nueva, contexto) => {
      if (contexto?.anterior) queryClient.setQueryData(CLAVE, contexto.anterior);
      setErrorAccion('No se pudo guardar el nuevo orden. Intente de nuevo.');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE }),
  });

  const mover = (i: number, paso: -1 | 1) => orden.mutate(moverServicio(items, i, paso));
  const enCurso = cambio.isPending ? cambio.variables?.id : undefined;
  // AC7.5.6: sin conexión, ordenar, ocultar y activar quedan deshabilitados.
  const enLinea = useEnLinea();
  const ocupado = cambio.isPending || orden.isPending || !enLinea;

  return (
    <div className={styles.contenido}>
      <Group justify="space-between" align="center" mb="md" gap="sm">
        <Title order={1} className={styles.titulo}>
          Servicios
        </Title>
        <Button component={Link} href={`/${locale}/admin/servicios/nuevo`}>
          Nuevo servicio
        </Button>
      </Group>

      {lista.isPending && (
        <Group gap="sm" py="lg">
          <Loader size="sm" />
          <Text>Cargando servicios…</Text>
        </Group>
      )}

      {lista.isError && (
        <Alert color="red" variant="light" role="alert" title="Error">
          <Text size="sm" mb="sm">
            No se pudieron cargar los servicios.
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
          Aún no hay servicios. Cree el primero con «Nuevo servicio».
        </Text>
      )}

      {lista.isSuccess && items.length > 0 && (
        <>
          <Text size="sm" c="dimmed" mb="sm">
            El orden de esta lista es el del sitio. Solo los activos se ven en el sitio.
          </Text>
          <Table className={styles.tabla} verticalSpacing="sm" highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Orden</Table.Th>
                <Table.Th>Título</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th>
                  <span className={styles.soloLectores}>Acciones</span>
                </Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {items.map((servicio, i) => {
                const activo = servicio.status === 'ACTIVE';
                const nombre = servicio.titulo.es;
                return (
                  <Table.Tr key={servicio.id}>
                    <Table.Td data-label="Orden">
                      <Group gap={6} wrap="nowrap">
                        <Tooltip label="Subir">
                          <ActionIcon
                            variant="default"
                            aria-label={`Subir ${nombre}`}
                            disabled={i === 0 || ocupado}
                            onClick={() => mover(i, -1)}
                          >
                            <ArrowUpIcon size={16} aria-hidden />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Bajar">
                          <ActionIcon
                            variant="default"
                            aria-label={`Bajar ${nombre}`}
                            disabled={i === items.length - 1 || ocupado}
                            onClick={() => mover(i, 1)}
                          >
                            <ArrowDownIcon size={16} aria-hidden />
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                    </Table.Td>
                    <Table.Td data-label="Título">{nombre}</Table.Td>
                    <Table.Td data-label="Estado">
                      <Badge variant="light" color={activo ? 'myGreen' : 'gray'}>
                        {activo ? 'Activo' : 'Oculto'}
                      </Badge>
                    </Table.Td>
                    <Table.Td className={styles.acciones}>
                      <Group gap="xs" justify="flex-end" wrap="nowrap">
                        <Button
                          component={Link}
                          href={`/${locale}/admin/servicios/${servicio.id}`}
                          size="xs"
                          variant="light"
                        >
                          Editar
                        </Button>
                        <Button
                          size="xs"
                          variant="default"
                          loading={enCurso === servicio.id}
                          disabled={ocupado && enCurso !== servicio.id}
                          // Ocultar pide confirmación (AC4.4.4); activar no.
                          onClick={() =>
                            activo ? setPorOcultar(servicio) : cambio.mutate(servicio)
                          }
                        >
                          {activo ? 'Ocultar' : 'Activar'}
                        </Button>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </>
      )}

      <Modal
        opened={porOcultar !== null}
        onClose={() => setPorOcultar(null)}
        title={`¿Ocultar «${porOcultar?.titulo.es ?? ''}»?`}
        centered
      >
        <Text size="sm" mb="md">
          Dejará de verse en el sitio hasta que lo vuelva a activar. No se borra nada.
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={() => setPorOcultar(null)}>
            Cancelar
          </Button>
          <Button
            loading={cambio.isPending}
            disabled={!enLinea}
            onClick={() => porOcultar && cambio.mutate(porOcultar)}
          >
            Sí, ocultar
          </Button>
        </Group>
      </Modal>
    </div>
  );
}

/** Listado de servicios del panel (US4.4): orden público, estado, editar, ocultar y activar. */
export function AdminServicios({ locale }: { readonly locale: string }) {
  // Sin reintentos automáticos: el error se muestra enseguida con «Reintentar».
  const [cliente] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      }),
  );
  return (
    <QueryClientProvider client={cliente}>
      <ListaServicios locale={locale} />
    </QueryClientProvider>
  );
}
