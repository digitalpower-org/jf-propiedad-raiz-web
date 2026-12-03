import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySession } from '@/server/session/jwt';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

/** Guardia de /admin/** (AC1.5.x): sin cookie __session válida, al login. */
export default async function ProtectedLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const cookieStore = await cookies();
  const valor = cookieStore.get('__session')?.value;
  const claims = valor ? verifySession(valor) : null;
  if (!claims) redirect(`/${locale}/admin/login`);
  return (
    <AdminShell locale={locale} email={claims.email}>
      {children}
    </AdminShell>
  );
}
