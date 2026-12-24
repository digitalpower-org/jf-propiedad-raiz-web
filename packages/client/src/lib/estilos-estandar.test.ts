import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';

// Guardián de docs/DESIGN-SYSTEM.md («Reglas que verifica la prueba»): fuera de globals.css los
// estilos solo usan tokens. Un valor suelto (un hex, un 0.05em, un radio de 12px) es justo la
// deriva que obligó a estandarizar el sitio el 2026-12-17. Si una regla necesita una excepción, se
// crea el token en globals.css y se documenta; no se relaja la prueba.

const SRC = fileURLToPath(new URL('..', import.meta.url));

function archivosCss(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = join(dir, entrada.name);
    if (entrada.isDirectory()) return archivosCss(ruta);
    return entrada.name.endsWith('.css') && entrada.name !== 'globals.css' ? [ruta] : [];
  });
}

const limpiar = (css: string) =>
  css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\((["']?)data:[^)]*\1\)/g, 'url()');

interface Declaracion {
  selector: string;
  propiedad: string;
  valor: string;
}

/** Declaraciones con el selector que las contiene (las reglas anidadas en @media cuentan igual). */
export function declaraciones(css: string): Declaracion[] {
  const resultado: Declaracion[] = [];
  const pila: string[] = [];
  let buffer = '';
  for (const caracter of limpiar(css)) {
    if (caracter === '{') {
      pila.push(buffer.trim());
      buffer = '';
    } else if (caracter === '}') {
      agregar(buffer);
      pila.pop();
      buffer = '';
    } else if (caracter === ';') {
      agregar(buffer);
      buffer = '';
    } else {
      buffer += caracter;
    }
  }
  function agregar(texto: string) {
    const dosPuntos = texto.indexOf(':');
    if (dosPuntos < 0 || pila.length === 0) return;
    const propiedad = texto.slice(0, dosPuntos).trim();
    if (propiedad.startsWith('--') || propiedad.includes(' ')) return;
    resultado.push({
      selector: pila[pila.length - 1] ?? '',
      propiedad,
      valor: texto.slice(dosPuntos + 1).trim(),
    });
  }
  return resultado;
}

const COLOR_LITERAL =
  /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\((?!\s*(?:0[\s,]+0[\s,]+0|255[\s,]+255[\s,]+255)\b)/i;
const TOKEN = /^var\(--[\w-]+\)$/;

/** Infracciones de las reglas del sistema de diseño en un CSS: «propiedad: valor (selector)». */
export function infracciones(css: string): string[] {
  return declaraciones(css).flatMap(({ selector, propiedad, valor }) => {
    const falla = (motivo: string) => [`${motivo}: ${propiedad}: ${valor} (${selector})`];
    if (COLOR_LITERAL.test(valor)) return falla('color fuera de token');
    // El brillo interior (`inset`) de los botones metálicos no es una sombra: puede ir escrito.
    if (propiedad === 'box-shadow' && /rgba?\(/i.test(valor.replace(/inset [^,]*?\([^)]*\)/g, '')))
      return falla('sombra fuera de token');
    if (propiedad === 'transition' && /^all\b/.test(valor)) return falla('transition: all');
    if (propiedad === 'letter-spacing' && !TOKEN.test(valor) && !/^(0|normal|inherit)$/.test(valor))
      return falla('espaciado fuera de token');
    if (propiedad === 'font-family' && !/^(var\(--font-(editorial|regola)\)|inherit)$/.test(valor))
      return falla('familia fuera de token');
    if (
      propiedad === 'font-size' &&
      !/^(var\(--text-[\w-]+\)|inherit|\d*\.?\d+em)$/.test(valor) &&
      !/icon|icono/i.test(selector)
    )
      return falla('tamaño fuera de token');
    if (
      propiedad === 'border-radius' &&
      !valor
        .split(/\s+/)
        .every((parte) => /^(0|50%|var\(--(radius|mantine-radius)-[\w-]+\))$/.test(parte))
    )
      return falla('radio fuera de token');
    return [];
  });
}

describe('estilos estándar (docs/DESIGN-SYSTEM.md)', () => {
  it('ningún CSS fuera de globals.css usa valores sueltos', () => {
    const encontradas = archivosCss(SRC).flatMap((ruta) =>
      infracciones(readFileSync(ruta, 'utf8')).map((texto) => `${relative(SRC, ruta)} → ${texto}`),
    );

    expect(encontradas).toEqual([]);
  });

  it('el manifiesto, que no puede leer variables CSS, repite los colores de globals.css', () => {
    const globales = readFileSync(join(SRC, 'app/globals.css'), 'utf8');
    const { background_color, theme_color } = manifest();

    expect(globales).toContain(`--color-crema: ${background_color};`);
    expect(globales).toMatch(new RegExp(`--gradiente-esmeralda: [^;]*${theme_color} 50%`));
  });

  it('control: detecta cada tipo de valor suelto', () => {
    const css = `.a{color:#0e5435}.b{background:rgba(6,116,62,.2)}.c{letter-spacing:.05em}
      .d{font-family:system-ui}.e{font-size:18px}.f{border-radius:12px}.g{transition:all .2s}
      .h{box-shadow:0 8px 24px rgb(0 0 0 / 10%)}`;

    expect(infracciones(css)).toHaveLength(8);
  });

  it('control: acepta tokens, velos negros o blancos, íconos en px y data-URI', () => {
    const css = `.a{color:var(--color-tinta);letter-spacing:var(--tracking-meta)}
      .b{background:rgba(0, 0, 0, 0.5);border:1px solid rgb(255 255 255 / 35%)}
      .g{box-shadow:inset 0 1px 0 rgb(255 255 255 / 25%), var(--shadow-sm)}
      .menuIcon{font-size:24px}.c{border-radius:0 0 var(--radius-cards) 50%}
      .d{background-image:url("data:image/svg+xml,%3Csvg stroke='%234d4d4d'/%3E")}
      @media (min-width: 768px){.e{font-size:var(--text-heading)}}`;

    expect(infracciones(css)).toEqual([]);
  });
});
