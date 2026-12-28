import { ListaLegales } from '@/components/admin/ListaLegales';

export default async function AdminLegalesPage({
  params,
}: {
  readonly params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return <ListaLegales locale={locale} />;
}
