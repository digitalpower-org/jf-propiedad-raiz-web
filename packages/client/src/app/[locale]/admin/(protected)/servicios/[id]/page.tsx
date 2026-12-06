import { EditarServicio } from '@/components/admin/EditarServicio';

export default async function EditarServicioPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  return <EditarServicio locale={locale} id={id} />;
}
