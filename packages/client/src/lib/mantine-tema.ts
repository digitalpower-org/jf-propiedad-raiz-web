import { createTheme } from '@mantine/core';

/** Verde de la marca en las 10 tonalidades de Mantine; la 6 es `--color-verde-bosque`. */
const VERDE_JF = [
  '#e8f5ee',
  '#d1ebdc',
  '#a3d6ba',
  '#72c096',
  '#48ad78',
  '#1f9a5c',
  '#0e5435',
  '#0a4029',
  '#023c1b',
  '#013014',
] as const;

/** Tema del panel /admin. */
export const temaAdmin = createTheme({
  primaryColor: 'myGreen',
  // La misma familia del sitio (globals.css); la fuente la carga el layout raíz.
  fontFamily: 'var(--font-regola)',
  colors: { myGreen: [...VERDE_JF] },
});

/**
 * Tema de los filtros del catálogo: el del panel con los radios del sitio
 * (`--radius-inputs` y `--radius-buttons`, ángulos rectos).
 */
export const temaPublico = createTheme({
  ...temaAdmin,
  defaultRadius: 'md',
  radius: { md: 'var(--radius-inputs)' },
  primaryShade: 6,
  // Tamaño md: campos de 42 px y texto de 16 px (sin zoom automático de iOS al enfocar).
  components: {
    Select: { defaultProps: { size: 'md' } },
    MultiSelect: { defaultProps: { size: 'md' } },
    Cascader: { defaultProps: { size: 'md' } },
    NumberInput: { defaultProps: { size: 'md' } },
    RangeSlider: { defaultProps: { size: 'md' } },
    Button: { defaultProps: { size: 'md' } },
  },
});
