import { AdminPropiedades } from '@/components/admin/AdminPropiedades';

export default async function AdminPropiedadesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return <AdminPropiedades locale={locale} />;
}
