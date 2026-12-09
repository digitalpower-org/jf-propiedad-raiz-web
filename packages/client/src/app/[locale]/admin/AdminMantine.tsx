'use client';

import type { ReactNode } from 'react';
import { ColorSchemeScript, MantineProvider } from '@mantine/core';
import { temaAdmin } from '@/lib/mantine-tema';

/**
 * Mantine completo vive en el panel; en las páginas públicas solo lo usan los filtros del catálogo
 * (FiltrosMantine), con el CSS de sus componentes. El script fija el esquema claro antes de pintar, como hacía el layout raíz.
 */
export function AdminMantine({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <ColorSchemeScript />
      <MantineProvider theme={temaAdmin}>{children}</MantineProvider>
    </>
  );
}
