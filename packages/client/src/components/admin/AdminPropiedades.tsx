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
import { Alert, Badge, Button, Group, Loader, Table, Text, Title } from '@mantine/core';
import {
  activarInmueble,
  listarInmueblesAdmin,
  ocultarInmueble,
  type InmuebleAdmin,
  type OperacionInmueble,
} from '@/lib/admin-propiedades';
import { ApiError } from '@/lib/api-error';
import styles from './AdminPropiedades.module.css';
import { useEnLinea } from './useEnLinea';

const OPERACION: Record<OperacionInmueble, string> = {
  VENTA: 'Venta',
  ALQUILER: 'Alquiler',
  PROYECTO_SOBRE_PLANOS: 'Proyecto',
};

const CLAVE = ['admin', 'inmuebles'] as const;

/** Nombre en español de cada dato obligatorio para activar (AC1.7.3). */
const CAMPOS: Record<string, string> = {
  fotos: 'al menos una foto',
  operacion: 'la operación',
  tipo: 'el tipo de inmueble',
  titulo: 'el título en español',
  'titulo.es': 'el título en español',
  departamento: 'el departamento',
  municipio: 'el municipio',
  precio: 'el precio',
};

const enLista = (partes: string[]) =>
  partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;

/**
 * Si el backend rechaza la activación por datos faltantes (422 con detalles por campo), lo explica
 * en español y remite al editor; reintentar no lo arreglaría. Si no, mensaje genérico.
 */
function mensajeAccionFallida(error: unknown, inmueble: InmuebleAdmin): string {
  const ocultar = inmueble.status === 'ACTIVE';
  const detalles = error instanceof ApiError ? (error.details as unknown) : undefined;
  if (!ocultar && error instanceof ApiError && error.status === 422 && Array.isArray(detalles)) {
    const faltan = (detalles as { field?: string }[])
      .map((d) => CAMPOS[d.field ?? ''] ?? null)
      .filter((d): d is string => d !== null)
      .map((d) => d.replace(/^(el|la) /, ''));
    if (faltan.length > 0) {
      return `No se puede activar ${inmueble.codigo}: le falta ${enLista(faltan)}. Ábralo con «Editar» para completarlo.`;
    }
  }
  return `No se pudo ${ocultar ? 'ocultar' : 'activar'} ${inmueble.codigo}. Intente de nuevo.`;
}

function ListaInmuebles({ locale }: { readonly locale: string }) {
  const queryClient = useQueryClient();
  const lista = useQuery({ queryKey: CLAVE, queryFn: listarInmueblesAdmin });
  const enLinea = useEnLinea(); // AC7.5.6
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const cambio = useMutation({
    mutationFn: (inmueble: InmuebleAdmin) =>
      inmueble.status === 'ACTIVE' ? ocultarInmueble(inmueble.id) : activarInmueble(inmueble.id),
    onMutate: () => setErrorAccion(null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE }),
    onError: (error, inmueble) => setErrorAccion(mensajeAccionFallida(error, inmueble)),
  });
  const enCurso = cambio.isPending ? cambio.variables?.id : undefined;
  const items = lista.data ?? [];

  return (
    <div className={styles.contenido}>
      <Group justify="space-between" align="center" mb="md" gap="sm">
        <Title order={1} className={styles.titulo}>
          Inmuebles
        </Title>
        <Button component={Link} href={`/${locale}/admin/propiedades/nueva`}>
          Nuevo inmueble
        </Button>
      </Group>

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
                    <Group gap="xs" justify="flex-end" wrap="nowrap">
                      <Button
                        component={Link}
                        href={`/${locale}/admin/propiedades/${inmueble.id}`}
                        size="xs"
                        variant="light"
                      >
                        Editar
                      </Button>
                      <Button
                        size="xs"
                        variant="default"
                        loading={enCurso === inmueble.id}
                        disabled={(cambio.isPending && enCurso !== inmueble.id) || !enLinea}
                        onClick={() => cambio.mutate(inmueble)}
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
      )}
    </div>
  );
}

/** Listado de inmuebles del panel (AC4.1.1): código, título, operación, estado; ocultar/activar. */
export function AdminPropiedades({ locale }: { readonly locale: string }) {
  // Sin reintentos automáticos: el error se muestra enseguida con «Reintentar».
  const [cliente] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      }),
  );
  return (
    <QueryClientProvider client={cliente}>
      <ListaInmuebles locale={locale} />
    </QueryClientProvider>
  );
}
