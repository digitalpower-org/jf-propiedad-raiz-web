'use client';

import { CargarEditor } from '@/components/admin/CargarEditor';
import { LegalForm } from '@/components/admin/LegalForm';
import { obtenerLegalAdmin } from '@/lib/admin-paginas';
import type { ContenidoLegal, DocumentoLegal } from '@/lib/textos-legales';

interface EditarLegalProps {
  readonly documento: DocumentoLegal;
  readonly nombre: string;
  /** Texto del código: es lo que se edita la primera vez. */
  readonly base: ContenidoLegal;
  readonly rutaPublica: string;
}

/** Página `/admin/legales/<documento>` (US4.6). */
export function EditarLegal({ documento, nombre, base, rutaPublica }: EditarLegalProps) {
  return (
    <CargarEditor
      que="el texto legal"
      clave={['legales', documento]}
      leer={() => obtenerLegalAdmin(documento, base)}
    >
      {(texto) => (
        <LegalForm documento={documento} nombre={nombre} texto={texto} rutaPublica={rutaPublica} />
      )}
    </CargarEditor>
  );
}
