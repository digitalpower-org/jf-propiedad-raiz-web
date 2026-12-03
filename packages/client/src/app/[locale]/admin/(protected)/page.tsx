import { AdminHome } from '@/components/admin/AdminHome';

export default async function AdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <AdminHome locale={locale} />;
}
