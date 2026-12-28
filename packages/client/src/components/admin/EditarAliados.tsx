'use client';

import { AliadosForm } from '@/components/admin/AliadosForm';
import { CargarEditor } from '@/components/admin/CargarEditor';
import { obtenerAliadosAdmin } from '@/lib/admin-paginas';

/** Página `/admin/aliados` (US4.7). */
export function EditarAliados() {
  return (
    <CargarEditor que="las empresas aliadas" clave={['aliados']} leer={obtenerAliadosAdmin}>
      {(aliados) => <AliadosForm aliados={aliados} />}
    </CargarEditor>
  );
}
