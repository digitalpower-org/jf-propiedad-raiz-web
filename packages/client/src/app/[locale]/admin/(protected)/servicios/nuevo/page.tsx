import { ServicioForm } from '@/components/admin/ServicioForm';

export default async function NuevoServicioPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return <ServicioForm locale={locale} />;
}
