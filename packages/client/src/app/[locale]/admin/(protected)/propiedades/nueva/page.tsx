import { InmuebleForm } from '@/components/admin/InmuebleForm';

export default async function NuevoInmueblePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return <InmuebleForm locale={locale} />;
}
