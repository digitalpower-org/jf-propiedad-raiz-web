'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { Alert, Button, Paper, Text, Title } from '@mantine/core';
import { GoogleLogoIcon } from '@phosphor-icons/react/ssr';
import { getFirebaseAuth, signOut } from '@/lib/firebase-client';
import { renewSession } from '@/lib/auth-session';
import { BrandLogo } from '@/components/BrandLogo';
import styles from './AdminLogin.module.css';

/** Códigos de Firebase que significan «el usuario canceló»: no son errores que mostrar. */
const CANCELACIONES = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request']);

function mensajeDeError(code: string): string {
  switch (code) {
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana de Google. Permita las ventanas emergentes e intente de nuevo.';
    case 'auth/network-request-failed':
      return 'Error de conexión. Verifique su internet e intente de nuevo.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espere unos minutos e intente de nuevo.';
    default:
      return 'No fue posible iniciar sesión. Intente de nuevo.';
  }
}

const SIN_ACCESO =
  'Esta cuenta de Google no tiene acceso al panel. Ingrese con una cuenta autorizada.';

/** Acceso al panel solo con Google (AC1.1.8: sin correo y contraseña ni registro). */
export function AdminLogin() {
  const router = useRouter();
  const locale = (useParams().locale as string | undefined) ?? 'es';
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entrar = async () => {
    setCargando(true);
    setError(null);
    const auth = getFirebaseAuth();
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (!CANCELACIONES.has(code)) setError(mensajeDeError(code));
      setCargando(false);
      return;
    }
    try {
      // Canjea el idToken por la cookie __session (el BFF valida authorized_users).
      await renewSession();
    } catch {
      setError(SIN_ACCESO);
      await signOut(auth).catch(() => undefined);
      setCargando(false);
      return;
    }
    router.replace(`/${locale}/admin`);
    router.refresh();
  };

  return (
    <main className={styles.pagina}>
      <Paper withBorder shadow="md" radius="md" p="xl" className={styles.tarjeta}>
        <BrandLogo className={styles.logo} alt="JF Propiedad Raíz" priority />
        <Title order={1} size="h3" ta="center">
          Acceso al panel de administración
        </Title>
        <Text c="dimmed" ta="center" size="sm">
          Ingrese con la cuenta de Google autorizada por JF Propiedad Raíz.
        </Text>
        {error && (
          <Alert color="red" variant="light" role="alert">
            {error}
          </Alert>
        )}
        <Button
          size="md"
          variant="default"
          fullWidth
          leftSection={<GoogleLogoIcon size={20} weight="bold" aria-hidden />}
          onClick={entrar}
          loading={cargando}
        >
          Continuar con Google
        </Button>
      </Paper>
    </main>
  );
}
