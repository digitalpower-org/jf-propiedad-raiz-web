/**
 * AC0.1.8 — gen:routes: catálogo del BFF derivado de las specs, biyección entre operaciones
 * reenviadas y contrato interno, y operaciones internas exentas con `x-bff-exempt`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { describe, expect, it } from 'vitest';

import { buildCatalog } from '../../scripts/gen-routes-lib.mjs';
import { ROUTES } from './routes';

const ok = { 200: { description: 'ok' } };
const op = (extra: Record<string, unknown> = {}) => ({ responses: ok, ...extra });

/** Contrato interno mínimo: una operación de negocio y una sonda de salud. */
const backendBase = () => ({
  paths: {
    '/api/v1/properties': { get: op() },
    '/health': { get: op({ 'x-bff-exempt': 'Sonda de la plataforma.' }) },
  },
});

describe('buildCatalog | rutas del BFF', () => {
  it('reenvía /api/<x> a /api/v1/<x> y deja exenta la sonda sin error', () => {
    const { rows, exempt, errors } = buildCatalog(
      { paths: { '/api/properties': { get: op({ security: [] }) } } },
      backendBase(),
    );
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        method: 'GET',
        path: '/api/properties',
        auth: 'public',
        internalPath: '/api/v1/properties',
      },
    ]);
    expect([...exempt]).toEqual([['GET /health', 'Sonda de la plataforma.']]);
  });

  it('resuelve la sesión global y la clave interna por operación', () => {
    const { rows, errors } = buildCatalog(
      {
        security: [{ session: [] }],
        paths: {
          '/api/properties': { get: op() },
          '/api/interno': {
            post: op({ security: [{ 'X-Internal-Key': [] }], 'x-bff-internal-path': null }),
          },
        },
      },
      backendBase(),
    );
    expect(errors).toEqual([]);
    expect(rows.map((r) => r.auth)).toEqual(['session', 'internal']);
    expect(rows[1]?.internalPath).toBeNull();
  });

  it('una ruta con x-bff-internal-path null se resuelve en el BFF y no cuenta en la biyección', () => {
    const { errors } = buildCatalog(
      {
        paths: {
          '/api/properties': { get: op() },
          '/api/auth/session': { post: op({ 'x-bff-internal-path': null }) },
        },
      },
      backendBase(),
    );
    expect(errors).toEqual([]);
  });

  it('marca los errores de forma de la spec pública', () => {
    const { errors } = buildCatalog(
      {
        paths: {
          '/fuera': { get: op({ 'x-bff-internal-path': null }) },
          '/api/properties': { get: op({ security: { session: [] } }) },
          '/api/raro': { get: op({ security: [{ oauth: [] }], 'x-bff-internal-path': null }) },
          '/api/numero': { get: op({ 'x-bff-internal-path': 42 }) },
        },
      },
      backendBase(),
    );
    expect(errors).toEqual([
      '/fuera: la superficie publica debe empezar por /api/',
      "GET /api/properties: 'security' no es una lista",
      'GET /api/raro: esquema de seguridad no soportado (oauth)',
      'GET /api/numero: x-bff-internal-path debe ser texto o null',
    ]);
  });

  it('rechaza destinos fuera del contrato interno o inexistentes', () => {
    const { errors } = buildCatalog(
      {
        paths: {
          '/api/properties': { get: op() },
          '/api/otro': { get: op({ 'x-bff-internal-path': '/otro' }) },
          '/api/fantasma': { get: op() },
        },
      },
      backendBase(),
    );
    expect(errors).toEqual([
      'GET /api/otro: destino fuera de /api/v1/ o /internal/ -> /otro',
      'GET /api/otro: destino inexistente en el contrato interno -> /otro',
      'GET /api/fantasma: destino inexistente en el contrato interno -> /api/v1/fantasma',
    ]);
  });
});

describe('buildCatalog | biyección y x-bff-exempt', () => {
  it('una operación interna sin origen y sin x-bff-exempt es un error', () => {
    const backend = backendBase();
    backend.paths['/api/v1/properties'] = { get: op(), post: op() } as never;
    const { errors } = buildCatalog({ paths: { '/api/properties': { get: op() } } }, backend);
    expect(errors).toEqual(['operacion interna sin origen publico -> POST /api/v1/properties']);
  });

  it('x-bff-exempt exige un motivo en texto', () => {
    const { errors } = buildCatalog(
      { paths: { '/api/properties': { get: op() } } },
      {
        paths: {
          '/api/v1/properties': { get: op() },
          '/health': { get: op({ 'x-bff-exempt': '  ' }) },
          '/ping': { get: op({ 'x-bff-exempt': true }) },
        },
      },
    );
    expect(errors).toEqual([
      'GET /health: x-bff-exempt debe ser un texto con el motivo',
      'GET /ping: x-bff-exempt debe ser un texto con el motivo',
      'operacion interna sin origen publico -> GET /health',
      'operacion interna sin origen publico -> GET /ping',
    ]);
  });

  it('ninguna ruta del BFF puede apuntar a una operación exenta', () => {
    const { errors } = buildCatalog(
      {
        paths: {
          '/api/properties': { get: op() },
          '/api/salud': { get: op({ 'x-bff-internal-path': '/health' }) },
        },
      },
      {
        paths: {
          '/api/v1/properties': { get: op() },
          '/api/v1/health': { get: op({ 'x-bff-exempt': 'Sonda.' }) },
          '/health': { get: op({ 'x-bff-exempt': 'Sonda.' }) },
        },
      },
    );
    expect(errors).toEqual([
      'GET /api/salud: destino fuera de /api/v1/ o /internal/ -> /health',
      'GET /api/salud: apunta a una operacion marcada x-bff-exempt -> GET /health',
    ]);
  });

  it('tolera specs vacías', () => {
    expect(buildCatalog({}, {})).toEqual({ rows: [], exempt: new Map(), errors: [] });
  });
});

describe('specs del repositorio', () => {
  const yaml = createRequire(import.meta.url)('js-yaml') as { load: (texto: string) => unknown };
  const leer = (archivo: string) =>
    yaml.load(fs.readFileSync(path.resolve(process.cwd(), '../../docs', archivo), 'utf8'));
  const catalogo = buildCatalog(leer('openapi.bff.yaml'), leer('openapi.backend.yaml'));

  it('generan el catálogo sin errores (gen:routes:check en CI)', () => {
    expect(catalogo.errors).toEqual([]);
  });

  it('routes.ts coincide con lo que se genera hoy', () => {
    expect(ROUTES).toEqual(catalogo.rows);
  });

  it('cada exención tiene motivo', () => {
    // email-notifications dejó de estar exenta: ya tiene ruta BFF (nota de monitoreo de US3.2).
    // restore es temporal: el BFF se añade en el handoff frontend (AC4.1.1).
    expect([...catalogo.exempt.keys()].sort()).toEqual([
      'GET /health',
      'POST /api/v1/properties/{idOrSlug}/restore',
      'POST /api/v1/webhooks/resend-delivery',
    ]);
  });
});
