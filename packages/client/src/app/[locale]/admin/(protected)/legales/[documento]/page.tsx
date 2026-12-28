import { notFound } from 'next/navigation';
import { EditarLegal } from '@/components/admin/EditarLegal';
import { getRoute } from '@/i18n/routes';
import { infoLegal } from '@/lib/textos-legales';
import { legalBase } from '@/server/legales';

export default async function AdminLegalPage({
  params,
}: {
  readonly params: Promise<{ locale: string; documento: string }>;
}) {
  const info = infoLegal((await params).documento);
  if (!info) notFound();

  return (
    <EditarLegal
      documento={info.documento}
      nombre={info.nombre}
      base={await legalBase(info.documento)}
      rutaPublica={getRoute(info.ruta, 'es')}
    />
  );
}
