import { AdminServicios } from '@/components/admin/AdminServicios';

export default async function AdminServiciosPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return <AdminServicios locale={locale} />;
}
