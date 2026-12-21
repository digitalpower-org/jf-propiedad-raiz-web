'use client';

import { useState } from 'react';
import Link from 'next/link';
import { QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Button, Group, Loader, Modal, Table, Tabs, Text, Title } from '@mantine/core';
import {
  activarInmueble,
  diasRestantes,
  listarInmueblesAdmin,
  ocultarInmueble,
  restaurarInmueble,
  type InmuebleAdmin,
  type OperacionInmueble,
} from '@/lib/admin-propiedades';
import { mensajeCarga, mensajePapelera } from '@/lib/mensajes-panel';
import { clienteAdmin, invalidarPanel } from '@/lib/admin-query-client';
import { EstadoPublicacion } from '@/components/admin/EstadoPublicacion';
import { ApiError } from '@/lib/api-error';
import styles from './AdminPropiedades.module.css';
import { useEnLinea } from './useEnLinea';

const OPERACION: Record<OperacionInmueble, string> = {
  VENTA: 'Venta',
  ALQUILER: 'Alquiler',
  PROYECTO_SOBRE_PLANOS: 'Proyecto',
};

const CLAVE = ['admin', 'inmuebles', 'all'] as const;
const CLAVE_PAPELERA = ['admin', 'inmuebles', 'deleted'] as const;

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
  const lista = useQuery({ queryKey: CLAVE, queryFn: () => listarInmueblesAdmin('all') });
  const enLinea = useEnLinea(); // AC7.5.6
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const cambio = useMutation({
    mutationFn: (inmueble: InmuebleAdmin) =>
      inmueble.status === 'ACTIVE' ? ocultarInmueble(inmueble.id) : activarInmueble(inmueble.id),
    onMutate: () => setErrorAccion(null),
    onSuccess: () => invalidarPanel(),
    onError: (error, inmueble) => setErrorAccion(mensajeAccionFallida(error, inmueble)),
  });
  const enCurso = cambio.isPending ? cambio.variables?.id : undefined;
  const items = lista.data ?? [];

  return (
    <>
      {lista.isPending && (
        <Group gap="sm" py="lg">
          <Loader size="sm" />
          <Text>Cargando inmuebles…</Text>
        </Group>
      )}

      {lista.isError && (
        <Alert color="red" variant="light" role="alert" title="Error">
          <Text size="sm" mb="sm">
            {mensajeCarga(lista.error, 'No se pudieron cargar los inmuebles.')}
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
                    <EstadoPublicacion activo={activo} />
                  </Table.Td>
                  <Table.Td className={styles.acciones}>
                    <Group gap="xs" justify="flex-end" wrap="nowrap">
                      <Button
                        component={Link}
                        href={`/${locale}/admin/propiedades/${inmueble.id}`}
                        size="xs"
                        variant="outline"
                      >
                        Editar
                      </Button>
                      <Button
                        size="xs"
                        // Activar es la acción que publica: botón lleno; ocultar, discreto.
                        variant={activo ? 'default' : 'filled'}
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
    </>
  );
}

/** Texto de los días que le quedan en la papelera; el color nunca es la única pista. */
function textoDias(expiresAt: string | null | undefined): string {
  const dias = diasRestantes(expiresAt);
  if (dias === null) return '—';
  if (dias === 0) return 'Pendiente de borrado';
  return dias === 1 ? '1 día' : `${dias} días`;
}

/**
 * Papelera (AC1.7.10, AC1.7.11): inmuebles eliminados con los días que les quedan y «Restaurar».
 * Solo se pide al abrir la pestaña. El backend decide si se puede restaurar; la fecha es
 * orientativa.
 */
function Papelera() {
  const lista = useQuery({
    queryKey: CLAVE_PAPELERA,
    queryFn: () => listarInmueblesAdmin('deleted'),
  });
  const enLinea = useEnLinea();
  const [confirmar, setConfirmar] = useState<InmuebleAdmin | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const restaurar = useMutation({
    mutationFn: (inmueble: InmuebleAdmin) => restaurarInmueble(inmueble.id),
    onMutate: () => setAviso(null),
    onSuccess: (_datos, inmueble) => {
      setAviso({
        tipo: 'ok',
        texto: `${inmueble.codigo} se restauró. Está en «Inmuebles» como oculto; actívelo cuando quiera publicarlo.`,
      });
    },
    onError: (error, inmueble) =>
      setAviso({ tipo: 'error', texto: mensajePapelera(error, inmueble.codigo, 'restaurar') }),
    // Con éxito o con 404/409, las dos pestañas quedan viejas: se vuelven a pedir.
    onSettled: () => {
      setConfirmar(null);
      void invalidarPanel();
    },
  });
  const items = lista.data ?? [];

  return (
    <>
      <Text size="sm" c="dimmed" mb="md">
        Los inmuebles eliminados se guardan aquí 30 días. Después se borran definitivamente con sus
        fotos.
      </Text>

      {aviso && (
        <Alert
          color={aviso.tipo === 'ok' ? 'myGreen' : 'red'}
          variant="light"
          role={aviso.tipo === 'ok' ? 'status' : 'alert'}
          mb="md"
        >
          {aviso.texto}
        </Alert>
      )}

      {lista.isPending && (
        <Group gap="sm" py="lg">
          <Loader size="sm" />
          <Text>Cargando papelera…</Text>
        </Group>
      )}

      {lista.isError && (
        <Alert color="red" variant="light" role="alert" title="Error">
          <Text size="sm" mb="sm">
            {mensajeCarga(lista.error, 'No se pudo cargar la papelera.')}
          </Text>
          <Button size="xs" variant="default" onClick={() => void lista.refetch()}>
            Reintentar
          </Button>
        </Alert>
      )}

      {lista.isSuccess && items.length === 0 && (
        <Text c="dimmed" py="lg">
          La papelera está vacía.
        </Text>
      )}

      {lista.isSuccess && items.length > 0 && (
        <Table className={styles.tabla} verticalSpacing="sm" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Código</Table.Th>
              <Table.Th>Título</Table.Th>
              <Table.Th>Operación</Table.Th>
              <Table.Th>Días restantes</Table.Th>
              <Table.Th>
                <span className={styles.soloLectores}>Acciones</span>
              </Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((inmueble) => (
              <Table.Tr key={inmueble.id}>
                <Table.Td data-label="Código" className={styles.codigo}>
                  {inmueble.codigo}
                </Table.Td>
                <Table.Td data-label="Título">{inmueble.titulo.es}</Table.Td>
                <Table.Td data-label="Operación">{OPERACION[inmueble.operacion]}</Table.Td>
                <Table.Td data-label="Días restantes">{textoDias(inmueble.expiresAt)}</Table.Td>
                <Table.Td className={styles.acciones}>
                  <Button
                    size="xs"
                    variant="light"
                    aria-label={`Restaurar ${inmueble.codigo}`}
                    loading={restaurar.isPending && restaurar.variables?.id === inmueble.id}
                    disabled={restaurar.isPending || !enLinea}
                    onClick={() => setConfirmar(inmueble)}
                  >
                    Restaurar
                  </Button>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}

      <Modal
        opened={confirmar !== null}
        onClose={() => !restaurar.isPending && setConfirmar(null)}
        closeOnClickOutside={!restaurar.isPending}
        closeOnEscape={!restaurar.isPending}
        title={confirmar ? `¿Restaurar ${confirmar.codigo}?` : ''}
        centered
      >
        <Text size="sm" mb="md">
          {confirmar?.titulo.es} volverá al panel como oculto, con sus fotos. No se publica hasta
          que lo active.
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button
            variant="default"
            disabled={restaurar.isPending}
            onClick={() => setConfirmar(null)}
          >
            Cancelar
          </Button>
          <Button
            loading={restaurar.isPending}
            disabled={!enLinea}
            onClick={() => confirmar && restaurar.mutate(confirmar)}
          >
            Sí, restaurar
          </Button>
        </Group>
      </Modal>
    </>
  );
}

function Secciones({ locale }: { readonly locale: string }) {
  const [pestana, setPestana] = useState<string | null>('inmuebles');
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
      {/* Sin `keepMounted`: la papelera solo se pide al abrir su pestaña. */}
      <Tabs value={pestana} onChange={setPestana} keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="inmuebles">Inmuebles</Tabs.Tab>
          <Tabs.Tab value="papelera">Papelera</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="inmuebles">
          <ListaInmuebles locale={locale} />
        </Tabs.Panel>
        <Tabs.Panel value="papelera">
          <Papelera />
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}

/**
 * Listado de inmuebles del panel (AC4.1.1): código, título, operación, estado; ocultar/activar.
 * La pestaña «Papelera» lista los eliminados y permite restaurarlos (AC1.7.10, AC1.7.11).
 */
export function AdminPropiedades({ locale }: { readonly locale: string }) {
  // Sin reintentos automáticos: el error se muestra enseguida con «Reintentar».
  return (
    <QueryClientProvider client={clienteAdmin()}>
      <Secciones locale={locale} />
    </QueryClientProvider>
  );
}
