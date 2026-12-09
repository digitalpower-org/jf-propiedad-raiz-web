'use client';

import type { ReactNode } from 'react';
import { ColorSchemeScript, MantineProvider } from '@mantine/core';
// Solo el CSS de los componentes que usan los filtros, no `styles.css` completo: su baseline
// cambiaría el `body` y la tipografía del sitio.
// Variables por defecto del tema: el proveedor solo inyecta las que el tema cambia.
import '@mantine/core/styles/default-css-variables.css';
import '@mantine/core/styles/global.css';
import '@mantine/core/styles/UnstyledButton.css';
import '@mantine/core/styles/CloseButton.css';
import '@mantine/core/styles/Button.css';
import '@mantine/core/styles/Badge.css';
import '@mantine/core/styles/Input.css';
import '@mantine/core/styles/NumberInput.css';
import '@mantine/core/styles/Popover.css';
import '@mantine/core/styles/ScrollArea.css';
import '@mantine/core/styles/Combobox.css';
import '@mantine/core/styles/Pill.css';
import '@mantine/core/styles/PillsInput.css';
import '@mantine/core/styles/Cascader.css';
import '@mantine/core/styles/Slider.css';
import { temaPublico } from '@/lib/mantine-tema';

/**
 * Mantine en las páginas públicas, solo alrededor de los filtros del catálogo (decisión del
 * 2026-12-09, PERFORMANCE.md §10.4). El script fija el esquema claro antes de pintar: sin él, las
 * variables de color de Mantine no aplican hasta hidratar.
 */
export function FiltrosMantine({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <ColorSchemeScript forceColorScheme="light" />
      <MantineProvider theme={temaPublico} forceColorScheme="light">
        {children}
      </MantineProvider>
    </>
  );
}
