import { EditarInmueble } from '@/components/admin/EditarInmueble';

export default async function EditarInmueblePage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  return <EditarInmueble locale={locale} id={id} />;
}
