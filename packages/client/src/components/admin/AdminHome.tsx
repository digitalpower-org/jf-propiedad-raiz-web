'use client';

// Cliente: pasa `Link` como `component` a la Card de Mantine (no se puede desde el servidor).
import Link from 'next/link';
import { Badge, Card, Group, SimpleGrid, Text, Title } from '@mantine/core';
import { SECCIONES_ADMIN, rutaAdmin, type SeccionAdmin } from './secciones';
import styles from './AdminHome.module.css';

function Contenido({ seccion }: { readonly seccion: SeccionAdmin }) {
  return (
    <>
      <Group justify="space-between" wrap="nowrap" mb="xs">
        <Title order={2} size="h4">
          {seccion.etiqueta}
        </Title>
        {!seccion.disponible && (
          <Badge variant="light" color="gray">
            Próximamente
          </Badge>
        )}
      </Group>
      <Text size="sm" c="dimmed">
        {seccion.descripcion}
      </Text>
    </>
  );
}

/** Inicio del panel: una tarjeta por sección. Las que no existen aún, deshabilitadas. */
export function AdminHome({ locale }: { readonly locale: string }) {
  const secciones = SECCIONES_ADMIN.filter((s) => s.clave !== 'inicio');
  return (
    <div className={styles.contenido}>
      <Title order={1} className={styles.titulo}>
        Panel de Administración
      </Title>
      <Text c="dimmed" mb="lg">
        Elija una sección para administrar el contenido del sitio.
      </Text>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {secciones.map((seccion) =>
          seccion.disponible ? (
            <Card
              key={seccion.clave}
              component={Link}
              href={rutaAdmin(locale, seccion)}
              withBorder
              radius="md"
              padding="lg"
              className={styles.enlace}
            >
              <Contenido seccion={seccion} />
            </Card>
          ) : (
            <Card
              key={seccion.clave}
              withBorder
              radius="md"
              padding="lg"
              aria-disabled
              className={styles.deshabilitada}
            >
              <Contenido seccion={seccion} />
            </Card>
          ),
        )}
      </SimpleGrid>
    </div>
  );
}
