import type { Metadata } from 'next';
// Mantine (JS y CSS) solo se carga en el panel; las páginas públicas usan controles nativos.
import '@mantine/core/styles.css';
// Estética editorial del sitio sobre Mantine (ángulos rectos, Cinzel); después de sus estilos.
import './admin-editorial.css';
import { AuthProvider } from '../AuthProvider';
import { AdminMantine } from './AdminMantine';

// El panel no se indexa (AC2.7.4/AC2.7.7).
export const metadata: Metadata = { robots: { index: false, follow: false } };

// La protección de /admin vive en (protected)/layout.tsx; este layout deja /admin/login fuera del
// grupo protegido. El SDK de Firebase (AuthProvider) solo se carga aquí, nunca en las páginas
// públicas (AC7.2.6).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminMantine>
      <AuthProvider>{children}</AuthProvider>
    </AdminMantine>
  );
}
