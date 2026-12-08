/**
 * Cabeceras de las lecturas públicas que el servidor hace al backend (ficha, destacados, servicios,
 * Nosotros, sitemap).
 *
 * Llevan la IP del visitante en `X-Client-IP` para que el backend limite por visitante: sin ella,
 * todas las visitas a una ruta caen en el mismo cubo `ssr:<ruta>` (`publicReadKey`) y unas pocas
 * decenas por minuto, bots incluidos, dejan la página en error para todos. Las reglas para sacar la
 * IP son las del BFF (`clientIpFromHeaders`): nunca se usa un `X-Client-IP` enviado por el cliente.
 *
 * Solo se llama durante una petición: lee `headers()` de Next.
 */

import 'server-only';
import { headers } from 'next/headers';
import { clientIpFromHeaders } from '@/server/catalog-prefetch';
import { env } from '@/server/config/server-config';

export async function cabecerasLecturaPublica(): Promise<Record<string, string>> {
  const cabeceras: Record<string, string> = {
    'X-Internal-Key': env.BFF_INTERNAL_KEY,
    Accept: 'application/json',
  };
  const clientIp = clientIpFromHeaders(await headers());
  if (clientIp) cabeceras['X-Client-IP'] = clientIp;
  return cabeceras;
}
