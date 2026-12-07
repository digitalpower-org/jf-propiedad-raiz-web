#!/usr/bin/env node
/**
 * Presupuesto de bytes del cliente (AC7.2.2, AC7.6.3, `docs/PERFORMANCE.md` §3 y §8).
 *
 * Mide el JavaScript y el CSS que el navegador descarga para hidratar cada ruta: los <script> y
 * <link rel="stylesheet"> del HTML que sirve un build de producción, comprimidos con gzip. Las
 * rutas públicas son dinámicas (leen el catálogo en cada visita), así que el HTML se pide al
 * servidor en marcha y los archivos se leen de `.next`. El total de página (imágenes y fuentes
 * incluidas) lo mide Lighthouse (`lighthouserc.json`).
 *
 * Uso (con `npm run build -w @jf/client` y `npm run start -w @jf/client -- -p 3001` en marcha):
 *   npm run analyze:bundle                         # listados es/en, informativo
 *   npm run analyze:bundle -- --enforce            # falla si se supera el presupuesto (CI)
 *   npm run analyze:bundle -- --route=/es/venta    # una ruta
 *   npm run analyze:bundle -- --route=/es/venta:310 --route=/es:270   # presupuesto por ruta (KB)
 *   npm run analyze:bundle -- --base-url=http://localhost:3000 --budget-kb=200
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const CLIENT_DIR = resolve(import.meta.dirname, '..', 'packages', 'client');
const NEXT_DIR = join(CLIENT_DIR, '.next');

/** AC7.2.2: el presupuesto de JS aplica a la primera carga de los listados. */
const DEFAULT_ROUTES = [
  '/es/venta',
  '/es/alquiler',
  '/es/proyectos',
  '/en/sale',
  '/en/rent',
  '/en/projects',
];
const DEFAULT_JS_BUDGET_KB = 200;

const argv = process.argv.slice(2);

function option(name, fallback) {
  const prefix = `--${name}=`;
  const found = argv.find((argument) => argument.startsWith(prefix));
  return found === undefined ? fallback : found.slice(prefix.length);
}

const enforce = argv.includes('--enforce');
const baseUrl = option('base-url', 'http://localhost:3001').replace(/\/$/, '');
const budgetKb = Number.parseFloat(option('budget-kb', String(DEFAULT_JS_BUDGET_KB)));
/** `--route=/es/venta` o `--route=/es/venta:310` (presupuesto propio en KB). */
const routes = argv
  .filter((argument) => argument.startsWith('--route='))
  .map((argument) => {
    const [path, propio] = argument.slice('--route='.length).split(':');
    return { path, budget: propio === undefined ? budgetKb : Number.parseFloat(propio) };
  });
const selectedRoutes =
  routes.length > 0 ? routes : DEFAULT_ROUTES.map((path) => ({ path, budget: budgetKb }));

function fail(message) {
  console.error(`analyze-bundle: ${message}`);
  process.exit(1);
}

if (!existsSync(NEXT_DIR)) {
  fail('no existe packages/client/.next; ejecuta antes `npm run build -w @jf/client`.');
}
if (!Number.isFinite(budgetKb) || budgetKb <= 0) {
  fail(`presupuesto inválido: ${option('budget-kb', '')}`);
}

const ASSET_PATTERN = /(?:src|href)="(\/_next\/[^"]+\.(?:js|css))"/g;

async function assetsForRoute(route) {
  let res;
  try {
    res = await fetch(`${baseUrl}${route}`);
  } catch {
    fail(
      `no responde ${baseUrl}; levanta el build con \`npm run start -w @jf/client -- -p 3001\`.`,
    );
  }
  if (!res.ok) fail(`${route} respondió ${res.status}.`);
  const html = await res.text();
  return [...new Set([...html.matchAll(ASSET_PATTERN)].map((match) => match[1]))];
}

function compressedSize(asset) {
  const file = join(NEXT_DIR, decodeURIComponent(asset.replace('/_next/', '')));
  if (!existsSync(file)) fail(`el HTML referencia ${asset}, pero no existe en .next.`);
  return gzipSync(readFileSync(file)).byteLength;
}

const formatKb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

const rows = [];
let failed = false;

for (const { path: route, budget } of selectedRoutes) {
  if (!Number.isFinite(budget) || budget <= 0) fail(`presupuesto inválido para ${route}.`);
  const assets = await assetsForRoute(route);
  const js = assets.filter((asset) => asset.endsWith('.js'));
  const css = assets.filter((asset) => asset.endsWith('.css'));
  const jsGzip = js.reduce((total, asset) => total + compressedSize(asset), 0);
  const cssGzip = css.reduce((total, asset) => total + compressedSize(asset), 0);
  const overBudget = jsGzip > budget * 1024;
  if (overBudget) failed = true;
  rows.push([
    route,
    formatKb(jsGzip),
    formatKb(cssGzip),
    `${js.length} js / ${css.length} css`,
    `≤ ${budget} KB`,
    overBudget ? 'EXCEDE' : 'OK',
  ]);
}

const header = ['Ruta', 'JS (gzip)', 'CSS (gzip)', 'Archivos', 'Presupuesto JS', 'Estado'];
const widths = header.map((cell, i) => Math.max(cell.length, ...rows.map((row) => row[i].length)));
const formatRow = (cells) => cells.map((cell, i) => cell.padEnd(widths[i])).join('  ');

console.log(formatRow(header));
console.log(widths.map((width) => '-'.repeat(width)).join('  '));
for (const row of rows) console.log(formatRow(row));

if (failed) {
  const message = 'presupuesto de JS inicial superado (gzip, PERFORMANCE.md §3 y §10).';
  if (enforce) fail(message);
  console.log(`\nAVISO: ${message}`);
}
