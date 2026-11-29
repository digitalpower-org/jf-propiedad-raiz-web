import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Una variable CSS usada sin valor de respaldo y sin definir invalida la declaración entera y la
// propiedad vuelve a su valor inicial (p. ej. un margen de 0). Esta prueba lista las huérfanas.
// PENDIENTES es la deuda conocida y solo puede encoger: al definir o corregir una hay que quitarla de
// la lista, y si aparece una nueva la prueba falla.

const SRC = fileURLToPath(new URL('..', import.meta.url));

const PENDIENTES = [
  '--font-weight-bold',
  '--font-weight-semibold',
  '--spacing-2',
  '--spacing-3',
  '--spacing-4',
  '--spacing-48',
  '--spacing-72',
  '--text-lg',
  '--text-sm',
];

function archivosCss(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = join(dir, entrada.name);
    if (entrada.isDirectory()) return archivosCss(ruta);
    return entrada.name.endsWith('.css') ? [ruta] : [];
  });
}

const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const nombres = (texto: string, patron: RegExp) =>
  Array.from(texto.matchAll(patron), (m) => m[1] ?? '').filter(Boolean);

function definidas(css: string): string[] {
  return nombres(sinComentarios(css), /(?:^|[\s;{])(--[\w-]+)\s*:/g);
}

function huerfanas(textos: readonly string[]): string[] {
  const todas = textos.map(sinComentarios);
  const definidasTodas = new Set(todas.flatMap(definidas));
  const usadas = todas.flatMap((css) => nombres(css, /var\(\s*(--[\w-]+)\s*\)/g));
  return [...new Set(usadas)]
    .filter((nombre) => !definidasTodas.has(nombre) && !nombre.startsWith('--mantine-'))
    .sort();
}

describe('variables CSS', () => {
  it('no hay variables usadas sin definir, salvo la deuda conocida', () => {
    const textos = archivosCss(SRC).map((ruta) => readFileSync(ruta, 'utf8'));

    expect(huerfanas(textos)).toEqual([...PENDIENTES].sort());
  });

  it('control: el detector marca la huérfana y no las definidas ni las que tienen respaldo', () => {
    const css = '.a{margin:0 0 var(--x)} .b{padding:var(--y, 4px)} :root{--z:1px} .c{gap:var(--z)}';

    expect(huerfanas([css])).toEqual(['--x']);
  });

  it('control: el detector ignora los comentarios', () => {
    expect(huerfanas(['/* var(--c) */ .a{color:red}'])).toEqual([]);
  });

  it('control: el escaneo encuentra los CSS y los tokens de globals.css', () => {
    expect(archivosCss(SRC).length).toBeGreaterThan(20);
    expect(definidas(readFileSync(join(SRC, 'app/globals.css'), 'utf8'))).toContain('--spacing-16');
  });
});
