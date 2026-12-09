#!/usr/bin/env bash
# Gate de rendimiento (MT6.2, AC7.2.8, AC7.6.3; valores en docs/PERFORMANCE.md §3, §8 y §10).
# Necesita el catálogo de ejemplo en los emuladores (corre dentro de `emulators:exec` del Gate 8)
# y un build de producción del cliente (si no existe, lo hace).
#   1. Presupuesto de JS por ruta (scripts/analyze-bundle.mjs --enforce).
#   2. Lighthouse móvil sobre las rutas públicas de AC7.2.1 (lighthouserc.json, assertions en error).
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d packages/client/.next ] || npm run build -w @jf/client

npm run start -w @jf/client -- -p 3001 > .perf-ci-server.log 2>&1 &
SERVIDOR=$!
trap 'kill "$SERVIDOR" 2>/dev/null || true' EXIT
for _ in $(seq 1 90); do
  curl -sf -o /dev/null http://localhost:3001/es && break
  sleep 2
done

FICHA=/es/propiedad/apartamento-en-venta-en-quinta-JF-0001
node scripts/analyze-bundle.mjs --enforce \
  --route=/es/venta:320 --route=/es/alquiler:320 --route=/es/proyectos:320 \
  --route=/en/sale:320 --route=/en/rent:320 --route=/en/projects:320 \
  --route=/es:205 --route=/en:205 \
  --route="$FICHA:215" --route=/es/consigne-su-propiedad:215 --route=/es/terminos:205

CHROME_PATH="${CHROME_PATH:-$(node -e "console.log(require('playwright').chromium.executablePath())")}" \
  npx lhci autorun --config=lighthouserc.json
