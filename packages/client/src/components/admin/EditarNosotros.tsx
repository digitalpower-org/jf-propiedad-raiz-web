'use client';

import { CargarEditor } from '@/components/admin/CargarEditor';
import { NosotrosForm } from '@/components/admin/NosotrosForm';
import { obtenerNosotrosAdmin } from '@/lib/admin-nosotros';

/** Página `/admin/nosotros` (US4.5): carga el documento y muestra el editor. */
export function EditarNosotros() {
  return (
    <CargarEditor que="la página Nosotros" clave={['nosotros']} leer={obtenerNosotrosAdmin}>
      {(about) => <NosotrosForm about={about} />}
    </CargarEditor>
  );
}
