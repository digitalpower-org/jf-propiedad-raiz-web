// Lógica pura de gen:routes (AC0.1.8): de las dos specs ya cargadas al catálogo de rutas del BFF y
// la lista de errores. Sin E/S, para poder probarla (src/server/gen-routes-lib.test.ts).

export const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options', 'trace'];
const AUTH_SCHEMES = { session: 'session', 'X-Internal-Key': 'internal' };

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

function resolveAuth(op, where, globalSecurity, errors) {
  const security = has(op, 'security') ? op.security : globalSecurity;
  if (security !== undefined && !Array.isArray(security)) {
    errors.push(`${where}: 'security' no es una lista`);
    return 'public';
  }
  const schemes = [...new Set((security ?? []).flatMap((alt) => Object.keys(alt ?? {})))];
  if (schemes.length === 0) return 'public';
  const auth = AUTH_SCHEMES[schemes[0]];
  if (!auth || schemes.length > 1) {
    errors.push(`${where}: esquema de seguridad no soportado (${schemes.join(', ')})`);
    return 'public';
  }
  return auth;
}

function resolveInternalPath(op, publicPath) {
  if (has(op, 'x-bff-internal-path')) return op['x-bff-internal-path'];
  return publicPath.replace(/^\/api\//, '/api/v1/');
}

/**
 * Operaciones del contrato interno. `x-bff-exempt` (texto con el motivo) marca las que no tienen
 * origen en el BFF a propósito: las llama otro sistema (sondas de salud, webhooks) o su consumo
 * del BFF aún no existe. Quedan fuera de la biyección, pero ninguna ruta del BFF puede apuntarles.
 *
 * @returns {{ ops: Set<string>, exempt: Map<string, string> }}
 */
function backendOperations(backend, errors) {
  const ops = new Set();
  const exempt = new Map();
  for (const [backendPath, item] of Object.entries(backend?.paths ?? {})) {
    for (const method of METHODS) {
      const op = item?.[method];
      if (!op) continue;
      const key = `${method.toUpperCase()} ${backendPath}`;
      ops.add(key);
      if (!has(op, 'x-bff-exempt')) continue;
      const motivo = op['x-bff-exempt'];
      if (typeof motivo !== 'string' || motivo.trim() === '') {
        errors.push(`${key}: x-bff-exempt debe ser un texto con el motivo`);
        continue;
      }
      exempt.set(key, motivo.trim());
    }
  }
  return { ops, exempt };
}

/**
 * @returns {{ rows: { method: string, path: string, auth: string, internalPath: string | null }[],
 *   exempt: Map<string, string>, errors: string[] }}
 */
export function buildCatalog(bff, backend) {
  const errors = [];
  const globalSecurity = Array.isArray(bff?.security) ? bff.security : [];
  const { ops: backendOps, exempt } = backendOperations(backend, errors);

  const rows = [];
  for (const [publicPath, item] of Object.entries(bff?.paths ?? {})) {
    if (!item || typeof item !== 'object') continue;
    if (!publicPath.startsWith('/api/')) {
      errors.push(`${publicPath}: la superficie publica debe empezar por /api/`);
    }
    for (const method of METHODS) {
      const op = item[method];
      if (!op) continue;

      const where = `${method.toUpperCase()} ${publicPath}`;
      const auth = resolveAuth(op, where, globalSecurity, errors);
      const internalPath = resolveInternalPath(op, publicPath);

      if (internalPath !== null && typeof internalPath !== 'string') {
        errors.push(`${where}: x-bff-internal-path debe ser texto o null`);
        continue;
      }
      if (typeof internalPath === 'string') {
        const target = `${method.toUpperCase()} ${internalPath}`;
        if (!/^\/(api\/v1|internal)\//.test(internalPath)) {
          errors.push(`${where}: destino fuera de /api/v1/ o /internal/ -> ${internalPath}`);
        }
        if (!backendOps.has(target)) {
          errors.push(`${where}: destino inexistente en el contrato interno -> ${internalPath}`);
        } else if (exempt.has(target)) {
          errors.push(`${where}: apunta a una operacion marcada x-bff-exempt -> ${target}`);
        }
      }
      rows.push({ method: method.toUpperCase(), path: publicPath, auth, internalPath });
    }
  }

  const reached = new Set(
    rows
      .filter((row) => row.internalPath !== null)
      .map((row) => `${row.method} ${row.internalPath}`),
  );
  for (const backendOp of backendOps) {
    if (!reached.has(backendOp) && !exempt.has(backendOp)) {
      errors.push(`operacion interna sin origen publico -> ${backendOp}`);
    }
  }

  return { rows, exempt, errors };
}
