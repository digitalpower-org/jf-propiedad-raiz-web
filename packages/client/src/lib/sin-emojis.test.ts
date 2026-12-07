import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// La interfaz no usa emojis: los íconos son de Phosphor. Solo se aceptan emojis donde un ícono no
// cabe (por ejemplo, el texto de un mensaje de WhatsApp), que no vive en archivos .tsx.
// `©` y similares no cuentan: solo el emoji que se pinta como tal (con o sin selector de variación).

const SRC = fileURLToPath(new URL('..', import.meta.url));
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;

function archivosTsx(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = join(dir, entrada.name);
    if (entrada.isDirectory()) return archivosTsx(ruta);
    return entrada.name.endsWith('.tsx') && !entrada.name.endsWith('.test.tsx') ? [ruta] : [];
  });
}

function hallazgos(): string[] {
  return archivosTsx(SRC).flatMap((ruta) =>
    readFileSync(ruta, 'utf8')
      .split('\n')
      .flatMap((linea, i) => (EMOJI.test(linea) ? [`${relative(SRC, ruta)}:${i + 1}`] : [])),
  );
}

describe('interfaz sin emojis', () => {
  it('ningún componente ni página (.tsx) contiene emojis', () => {
    expect(hallazgos()).toEqual([]);
  });

  it('control: el detector reconoce emojis y no marca texto normal', () => {
    for (const emoji of ['🏠', '🏘️', '🏗️', '📱', '🌐']) expect(EMOJI.test(emoji)).toBe(true);
    for (const texto of ['Inicio', '© 2026', 'Casa 24h']) expect(EMOJI.test(texto)).toBe(false);
  });

  it('control: el escaneo sí encuentra archivos', () => {
    expect(archivosTsx(SRC).length).toBeGreaterThan(20);
  });
});
