'use client';

import type { ReactNode } from 'react';
import { ColorSchemeScript, MantineProvider, createTheme } from '@mantine/core';

const theme = createTheme({
  primaryColor: 'myGreen',
  // La misma familia del sitio (globals.css); la fuente la carga el layout raíz.
  fontFamily: 'var(--font-regola)',
  colors: {
    myGreen: [
      '#e8f5ee',
      '#d1ebdc',
      '#a3d6ba',
      '#72c096',
      '#48ad78',
      '#1f9a5c',
      '#06743e',
      '#035028',
      '#023c1b',
      '#013014',
    ],
  },
});

/**
 * Mantine solo vive en el panel (AC7.2.1): las páginas públicas usan controles nativos y no cargan
 * su JavaScript ni su CSS. El script fija el esquema claro antes de pintar, como hacía el layout raíz.
 */
export function AdminMantine({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <ColorSchemeScript />
      <MantineProvider theme={theme}>{children}</MantineProvider>
    </>
  );
}
