#!/usr/bin/env node
// Genera packages/client/src/server/routes.ts desde docs/openapi.bff.yaml.
// Uso: node scripts/gen-routes.mjs [--check]
//   --check  no escribe; sale con 1 si el fichero generado esta obsoleto.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildCatalog } from './gen-routes-lib.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const BFF_SPEC = path.join(REPO_ROOT, 'docs/openapi.bff.yaml');
const BACKEND_SPEC = path.join(REPO_ROOT, 'docs/openapi.backend.yaml');
const OUT_FILE = path.join(REPO_ROOT, 'packages/client/src/server/routes.ts');
const CHECK = process.argv.includes('--check');

const require = createRequire(path.join(REPO_ROOT, 'package.json'));
const yaml = require('js-yaml');
const prettier = require('prettier');

function fail(messages, exitCode = 1) {
  console.error('gen:routes — no se puede generar el catalogo:');
  for (const message of messages) console.error(`  ✗ ${message}`);
  process.exit(exitCode);
}

function loadSpec(file) {
  const rel = path.relative(REPO_ROOT, file);
  try {
    return yaml.load(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return fail([`${rel}: ${error.message}`]);
  }
}

const bff = loadSpec(BFF_SPEC);
const backend = loadSpec(BACKEND_SPEC);
const catalog = buildCatalog(bff, backend);
const { rows } = catalog;
const forwarded = rows.filter((row) => row.internalPath !== null);

if (catalog.errors.length > 0) fail(catalog.errors);

const literal = (value) => (value === null ? 'null' : `'${value}'`);
const entries = rows
  .map(
    (row) =>
      `  { method: '${row.method}', path: '${row.path}', auth: '${row.auth}', internalPath: ${literal(row.internalPath)} },`,
  )
  .join('\n');

const source = `// GENERADO por scripts/gen-routes.mjs — NO EDITAR A MANO.
// Fuente: docs/openapi.bff.yaml
export type RouteAuth = 'public' | 'session' | 'internal';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS' | 'TRACE';

export interface BffRoute {
  readonly method: HttpMethod;
  readonly path: string;
  readonly auth: RouteAuth;
  /** null = la ruta se resuelve en el BFF y no se reenvia al backend */
  readonly internalPath: string | null;
}

export const ROUTES = [
${entries}
] as const satisfies readonly BffRoute[];
`;

const prettierConfig = (await prettier.resolveConfig(OUT_FILE)) ?? {};
const output = await prettier.format(source, { ...prettierConfig, filepath: OUT_FILE });

const current = fs.existsSync(OUT_FILE) ? fs.readFileSync(OUT_FILE, 'utf8') : null;
const byAuth = rows.reduce((acc, row) => {
  acc[row.auth] = (acc[row.auth] ?? 0) + 1;
  return acc;
}, {});
const summary = `${rows.length} rutas (${Object.entries(byAuth)
  .map(([auth, total]) => `${total} ${auth}`)
  .join(
    ', ',
  )}); ${forwarded.length} reenviadas, ${rows.length - forwarded.length} locales; ${catalog.exempt.size} internas exentas`;

if (CHECK) {
  if (current !== output) {
    console.error('gen:routes — packages/client/src/server/routes.ts esta obsoleto.');
    console.error('  Ejecuta: npm run gen:routes -w @jf/client');
    process.exit(1);
  }
  console.log(`gen:routes — al dia: ${summary}`);
  process.exit(0);
}

if (current === output) {
  console.log(`gen:routes — sin cambios: ${summary}`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, output);
console.log(`gen:routes — escrito packages/client/src/server/routes.ts: ${summary}`);
