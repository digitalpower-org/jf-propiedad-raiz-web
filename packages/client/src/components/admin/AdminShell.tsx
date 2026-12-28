'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Alert, AppShell, Badge, Burger, Group, NavLink, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  BuildingsIcon,
  GlobeIcon,
  HandshakeIcon,
  HouseLineIcon,
  ScalesIcon,
  WifiSlashIcon,
  UsersThreeIcon,
  WrenchIcon,
} from '@phosphor-icons/react/ssr';
import { BrandLogo } from '@/components/BrandLogo';
import { LogoutButton } from '@/app/[locale]/admin/(protected)/LogoutButton';
import { SECCIONES_ADMIN, rutaAdmin, type SeccionAdmin } from './secciones';
import styles from './AdminShell.module.css';
import { useEnLinea } from './useEnLinea';

const ICONOS: Record<SeccionAdmin['clave'], ReactNode> = {
  inicio: <HouseLineIcon size={20} aria-hidden />,
  inmuebles: <BuildingsIcon size={20} aria-hidden />,
  servicios: <WrenchIcon size={20} aria-hidden />,
  nosotros: <UsersThreeIcon size={20} aria-hidden />,
  aliados: <HandshakeIcon size={20} aria-hidden />,
  legales: <ScalesIcon size={20} aria-hidden />,
};

interface AdminShellProps {
  readonly locale: string;
  readonly email: string;
  readonly children: ReactNode;
}

/** Marco del panel: cabecera con marca, usuario y salida; navegación lateral (móvil: Burger). */
export function AdminShell({ locale, email, children }: AdminShellProps) {
  const enLinea = useEnLinea();
  const [abierto, { toggle, close }] = useDisclosure(false);
  const pathname = usePathname();

  return (
    <AppShell
      header={{ height: 64 }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !abierto } }}
      padding="md"
      className={styles.shell}
    >
      <AppShell.Header className={styles.header}>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger
              opened={abierto}
              onClick={toggle}
              hiddenFrom="sm"
              size="sm"
              aria-label="Abrir menú del panel"
              aria-expanded={abierto}
              aria-controls="admin-navegacion"
            />
            <Link href={`/${locale}/admin`} className={styles.marca}>
              <BrandLogo className={styles.logo} />
              <span className={styles.marcaTexto}>Administración</span>
            </Link>
          </Group>
          <Group gap="md" wrap="nowrap">
            <Text size="sm" c="dimmed" visibleFrom="sm" className={styles.email}>
              {email}
            </Text>
            <LogoutButton />
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm" id="admin-navegacion">
        <nav aria-label="Secciones del panel">
          <Text size="xs" c="dimmed" hiddenFrom="sm" className={styles.emailMovil}>
            {email}
          </Text>
          {SECCIONES_ADMIN.map((seccion) => {
            const href = rutaAdmin(locale, seccion);
            if (!seccion.disponible) {
              return (
                <NavLink
                  key={seccion.clave}
                  component="div"
                  label={seccion.etiqueta}
                  leftSection={ICONOS[seccion.clave]}
                  rightSection={
                    <Badge size="xs" variant="light" color="gray">
                      Próximamente
                    </Badge>
                  }
                  disabled
                />
              );
            }
            // Inicio solo en su ruta exacta; las demás también en sus subrutas.
            const activo =
              pathname === href || (seccion.clave !== 'inicio' && pathname.startsWith(`${href}/`));
            return (
              <NavLink
                key={seccion.clave}
                component={Link}
                href={href}
                label={seccion.etiqueta}
                leftSection={ICONOS[seccion.clave]}
                active={activo}
                aria-current={activo ? 'page' : undefined}
                onClick={close}
              />
            );
          })}
          {/* AC1.5.9: sale al sitio sin cerrar la sesión; se vuelve por «Acceso administrador» del
              pie. Carga completa para no dejar los estilos del panel en el sitio. */}
          <NavLink
            component="a"
            href={`/${locale}`}
            label="Ver el sitio"
            leftSection={<GlobeIcon size={20} aria-hidden />}
            className={styles.verSitio}
          />
        </nav>
      </AppShell.Navbar>

      <AppShell.Main className={`${styles.main} ${enLinea ? '' : styles.mainSinConexion}`}>
        {/* AC7.5.6: aviso persistente mientras no haya conexión. */}
        {!enLinea && (
          <Alert
            role="status"
            color="orange"
            variant="filled"
            className={styles.sinConexion}
            icon={<WifiSlashIcon size={20} aria-hidden />}
            title="Sin conexión"
          >
            Lo escrito se conserva. Guardar y subir fotos vuelven con la conexión.
          </Alert>
        )}
        {children}
      </AppShell.Main>
    </AppShell>
  );
}
