import type { Metadata } from 'next';
// El panel usa muchos más componentes de Mantine que las páginas públicas.
import '@mantine/core/styles.css';
import { AuthProvider } from '../AuthProvider';

// El panel no se indexa (AC2.7.4/AC2.7.7).
export const metadata: Metadata = { robots: { index: false, follow: false } };

// La protección de /admin vive en (protected)/layout.tsx; este layout deja /admin/login fuera del
// grupo protegido. El SDK de Firebase (AuthProvider) solo se carga aquí, nunca en las páginas
// públicas (AC7.2.6).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
