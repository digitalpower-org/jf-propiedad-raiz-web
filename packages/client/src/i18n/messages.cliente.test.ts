import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { SOLO_SERVIDOR, loadMessages, mensajesDelCliente } from './messages';

// Los textos legales no viajan al navegador (AC7.2.1): solo los leen páginas de servidor.
const SRC = join(__dirname, '..');

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return /\.tsx?$/.test(nombre) && !/\.test\.tsx?$/.test(nombre) ? [ruta] : [];
  });
}

describe('mensajesDelCliente', () => {
  it('quita los namespaces de solo servidor y conserva el resto', async () => {
    const todos = await loadMessages('es');
    const cliente = mensajesDelCliente(todos);

    for (const namespace of SOLO_SERVIDOR) expect(cliente).not.toHaveProperty(namespace);
    expect(Object.keys(cliente).sort()).toEqual(
      Object.keys(todos)
        .filter((k) => !(SOLO_SERVIDOR as readonly string[]).includes(k))
        .sort(),
    );
    expect(cliente).toHaveProperty('property', todos.property);
  });

  it('ningún componente de cliente usa un namespace de solo servidor', () => {
    const deCliente = archivos(SRC).filter((ruta) =>
      /^\s*['"]use client['"]/.test(readFileSync(ruta, 'utf8')),
    );
    expect(deCliente.length).toBeGreaterThan(10);

    const usos = deCliente.flatMap((ruta) => {
      const codigo = readFileSync(ruta, 'utf8');
      return SOLO_SERVIDOR.filter((ns) =>
        new RegExp(`useTranslations\\(\\s*['"]${ns}['".]|['"]${ns}\\.`).test(codigo),
      ).map((ns) => `${ruta}: ${ns}`);
    });
    expect(usos).toEqual([]);
  });
});
