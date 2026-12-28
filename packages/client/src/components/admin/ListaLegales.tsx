'use client';

import Link from 'next/link';
import { Card, SimpleGrid, Text, Title } from '@mantine/core';
import { DOCUMENTOS_LEGALES } from '@/lib/textos-legales';
import styles from './AdminHome.module.css';

/** Página `/admin/legales` (US4.6): los tres textos legales del sitio. */
export function ListaLegales({ locale }: { readonly locale: string }) {
  return (
    <div className={styles.contenido}>
      <Title order={1} className={styles.titulo}>
        Textos legales
      </Title>
      <Text c="dimmed" mb="lg">
        Elija el texto que quiere editar.
      </Text>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {DOCUMENTOS_LEGALES.map(({ documento, nombre }) => (
          <Card
            key={documento}
            component={Link}
            href={`/${locale}/admin/legales/${documento}`}
            withBorder
            radius="md"
            padding="lg"
            className={styles.enlace}
          >
            <Title order={2} size="h4">
              {nombre}
            </Title>
          </Card>
        ))}
      </SimpleGrid>
    </div>
  );
}
