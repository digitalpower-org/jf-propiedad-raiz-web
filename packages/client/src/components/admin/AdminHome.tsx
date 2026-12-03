import { Badge, Card, Group, SimpleGrid, Text, Title } from '@mantine/core';
import { SECCIONES_ADMIN } from './secciones';
import styles from './AdminHome.module.css';

/** Inicio del panel: una tarjeta por sección. Las que no existen aún, deshabilitadas. */
export function AdminHome() {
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
        {secciones.map((seccion) => (
          <Card
            key={seccion.clave}
            withBorder
            radius="md"
            padding="lg"
            aria-disabled={!seccion.disponible || undefined}
            className={seccion.disponible ? undefined : styles.deshabilitada}
          >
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
          </Card>
        ))}
      </SimpleGrid>
    </div>
  );
}
