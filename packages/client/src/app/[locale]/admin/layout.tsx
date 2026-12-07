import type { Metadata } from 'next';

// El panel no se indexa (AC2.7.4/AC2.7.7).
export const metadata: Metadata = { robots: { index: false, follow: false } };

// La protección de /admin vive en (protected)/layout.tsx; este layout solo
// envuelve a sus hijos para que /admin/login quede fuera del grupo protegido.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
