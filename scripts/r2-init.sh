#!/usr/bin/env bash
# Inicializa el bucket local de R2 (Silo/MinIO) de forma idempotente.
# Cubre AC1.8.4 (CORS) y AC1.9.16 (lifecycle de pending/) en desarrollo.
set -euo pipefail

CONTAINER="${R2_CONTAINER:-local_r2_minio}"
BUCKET="${R2_BUCKET:-jf-media}"
ACCESS_KEY="${R2_ACCESS_KEY_ID:-minioadmin}"
SECRET_KEY="${R2_SECRET_ACCESS_KEY:-minioadmin}"
ENDPOINT="${R2_INTERNAL_ENDPOINT:-http://127.0.0.1:9000}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CORS_FILE="${ROOT_DIR}/infra/r2/cors.xml"
LIFECYCLE_FILE="${ROOT_DIR}/infra/r2/lifecycle.json"

classify_lifecycle() {
  local mode="$1" listing status=0
  listing="$(docker exec "${CONTAINER}" mc --json ilm rule ls "local/${BUCKET}")" || status=$?
  node --input-type=module -e '
    import { readFileSync } from "node:fs";
    import { isDeepStrictEqual } from "node:util";
    import process from "node:process";

    const [policyFile, bucket, status, mode] = process.argv.slice(1);
    function fail(message) {
      console.error(`ERROR: lifecycle de ${bucket}: ${message}`);
      process.exit(1);
    }
    let report;
    try {
      report = JSON.parse(readFileSync(0, "utf8"));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      fail("mc no devolvió un listado JSON válido");
    }
    const code = report?.error?.cause?.error?.Code;
    const absent = status === "1" && report?.status === "error" && code === "NoSuchLifecycleConfiguration";
    const rules = absent ? [] : report?.config?.Rules;
    if (!absent && (status !== "0" || report?.status !== "success" || !Array.isArray(rules))) {
      fail(`no se pudo leer la configuración (${code ?? `mc exit ${status}`})`);
    }
    if (rules.some((rule) => !rule || typeof rule !== "object" || Array.isArray(rule))) {
      fail("el listado contiene reglas malformadas");
    }

    // Clasificar ambos prefijos antes de devolver cualquier alta a Bash.
    const missing = [];
    for (const { ID: _id, ...expected } of JSON.parse(readFileSync(policyFile, "utf8")).Rules) {
      const prefix = expected.Filter.Prefix;
      const matches = rules.filter(({ Prefix, Filter }) =>
        [Prefix, Filter?.Prefix, Filter?.And?.Prefix].includes(prefix));
      const overlap = rules.find((rule) => {
        if (matches.includes(rule) || rule.Status === "Disabled" || !rule.Expiration) return false;
        const scope = rule.Filter?.And?.Prefix ?? rule.Filter?.Prefix ?? rule.Prefix ?? "";
        return prefix.startsWith(scope) || scope.startsWith(prefix);
      });
      if (overlap) fail(`${prefix}: expiración solapada (${overlap.ID ?? "sin ID"}); revisar antes de continuar`);
      if (matches.length > 1) fail(`${prefix}: ${matches.length} reglas coincidentes; se espera una sola`);
      if (matches.length === 0) {
        if (mode === "verify") fail(`${prefix}: falta la regla tras aplicar el lifecycle`);
        missing.push(`${prefix}\t${expected.Expiration.Days}`);
        continue;
      }
      const { ID, Prefix, ...actual } = matches[0];
      const rule = Prefix !== undefined && actual.Filter === undefined
        ? { ...actual, Filter: { Prefix } }
        : Prefix === undefined ? actual : { ...actual, Prefix };
      if (!isDeepStrictEqual(rule, expected)) {
        fail(`${prefix}: se espera una regla habilitada con expiración a ${expected.Expiration.Days} días y sin otras acciones; observada ${JSON.stringify({ ID, ...rule })}`);
      }
    }
    if (missing.length) console.log(missing.join("\n"));
  ' "${LIFECYCLE_FILE}" "${BUCKET}" "${status}" "${mode}" <<< "${listing}"
}

if ! docker inspect "${CONTAINER}" >/dev/null 2>&1; then
  echo "ERROR: el contenedor '${CONTAINER}' no existe. Ejecuta 'npm run r2:up'." >&2
  exit 1
fi

if [ ! -f "${CORS_FILE}" ]; then
  echo "ERROR: no se encontró ${CORS_FILE}" >&2
  exit 1
fi

echo "==> alias local"
docker exec "${CONTAINER}" mc alias set local "${ENDPOINT}" "${ACCESS_KEY}" "${SECRET_KEY}" >/dev/null

echo "==> bucket ${BUCKET}"
docker exec "${CONTAINER}" mc mb --ignore-existing "local/${BUCKET}" >/dev/null

missing="$(classify_lifecycle plan)"
if [[ -n "${missing}" ]]; then
  while IFS=$'\t' read -r prefix days; do
    docker exec "${CONTAINER}" mc ilm rule add --prefix "${prefix}" --expire-days "${days}" "local/${BUCKET}" >/dev/null
  done <<< "${missing}"
  classify_lifecycle verify
fi

echo "==> CORS"
docker cp "${CORS_FILE}" "${CONTAINER}:/tmp/cors.xml" >/dev/null
docker exec "${CONTAINER}" mc cors set "local/${BUCKET}" /tmp/cors.xml >/dev/null

echo "==> lectura anónima (emula dominio público de R2)"
docker exec "${CONTAINER}" mc anonymous set download "local/${BUCKET}" >/dev/null

echo "==> estado"
docker exec "${CONTAINER}" mc cors get "local/${BUCKET}"
docker exec "${CONTAINER}" mc ilm rule ls "local/${BUCKET}"
docker exec "${CONTAINER}" mc anonymous get "local/${BUCKET}"
