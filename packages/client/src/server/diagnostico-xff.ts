/**
 * DIAGNÓSTICO TEMPORAL (2026-12-17). Se quita en cuanto se lea el log en producción.
 *
 * En App Hosting todos los visitantes caían en el mismo cubo del límite de peticiones: el
 * penúltimo valor de `X-Forwarded-For` no es la IP del visitante. Este registro muestra la forma
 * de la cabecera (cuántas entradas y en qué orden) para elegir la posición correcta. Las IP salen
 * enmascaradas (último bloque) y no se registra ninguna otra cabecera con valor: solo los nombres
 * de las cabeceras de proxy presentes.
 */

const CABECERAS_PROXY = [
  'x-forwarded-for',
  'x-real-ip',
  'forwarded',
  'x-client-ip',
  'x-appengine-user-ip',
  'x-envoy-external-address',
  'x-forwarded-proto',
  'via',
  'cdn-loop',
];

/** `181.52.10.77` → `181.52.10.x`; IPv6 → primeros cuatro grupos y `:x`. */
export function enmascararIp(valor: string): string {
  const ip = valor.trim();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.replace(/\.\d{1,3}$/, '.x');
  if (ip.includes(':')) return `${ip.split(':').slice(0, 4).join(':')}:x`;
  return '?';
}

export function formaXff(headers: Headers, origen: string) {
  const entradas =
    headers
      .get('x-forwarded-for')
      ?.split(',')
      .map((valor) => valor.trim())
      .filter(Boolean) ?? [];
  const realIp = headers.get('x-real-ip');
  return {
    message: 'diagnostico_xff',
    origen,
    total: entradas.length,
    entradas: entradas.map(enmascararIp),
    xRealIp: realIp ? enmascararIp(realIp) : null,
    presentes: CABECERAS_PROXY.filter((nombre) => headers.has(nombre)),
  };
}

export function registrarFormaXff(headers: Headers, origen: string): void {
  console.info(JSON.stringify(formaXff(headers, origen)));
}
