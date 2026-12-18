/**
 * IP del visitante para los límites por IP del backend (`X-Client-IP`).
 *
 * En App Hosting, Google agrega a `X-Forwarded-For` la IP del visitante y dos saltos propios
 * (proxy y balanceador). Medido en producción el 2026-12-18 con dos redes distintas, en las
 * páginas pintadas en el servidor y en las rutas `/api`:
 *
 *   x-forwarded-for: [lo que mande el cliente, …], VISITANTE, 35.219.200.x, 192.178.13.x
 *
 * Por eso la IP es el tercer valor desde el final. Lo que mande el cliente queda a la izquierda
 * y no la altera. Antes se tomaba el penúltimo (el proxy de Google): todos los visitantes
 * compartían un mismo límite. Con menos de tres valores (desarrollo local, pruebas) se usa el
 * primero. Un `X-Client-IP` enviado por el navegador nunca se usa.
 */
export const SALTOS_DE_GOOGLE = 2;

export function ipDelVisitante(headers: Headers): string | undefined {
  const valores = headers
    .get('x-forwarded-for')
    ?.split(',')
    .map((valor) => valor.trim())
    .filter(Boolean);

  const desdeXff =
    valores && valores.length > SALTOS_DE_GOOGLE
      ? valores.at(-(SALTOS_DE_GOOGLE + 1))
      : valores?.[0];

  return desdeXff || headers.get('x-real-ip')?.trim() || undefined;
}
