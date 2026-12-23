/** Sesión de admin para las E2E con backend real (gate 8), firmada como lo hace el BFF. */
import crypto from 'node:crypto';
import { test, type BrowserContext } from '@playwright/test';

/** Misma forma que `signSession` del BFF (HS256, iss/aud fijos y exp - iat = SESSION_TTL). */
function firmarSesion(secreto: string): string {
  const ahora = Math.floor(Date.now() / 1000);
  const ttl = Number(process.env.SESSION_TTL ?? 3900);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const cabecera = b64({ alg: 'HS256', typ: 'JWT' });
  const cuerpo = b64({
    sub: 'e2e-admin',
    email: 'e2e-admin@example.invalid',
    role: 'admin',
    iss: 'jf-bff',
    aud: 'jf-web',
    iat: ahora,
    exp: ahora + ttl,
  });
  const firma = crypto
    .createHmac('sha256', secreto)
    .update(`${cabecera}.${cuerpo}`)
    .digest('base64url');
  return `${cabecera}.${cuerpo}.${firma}`;
}

export async function iniciarSesion(context: BrowserContext, baseURL: string) {
  const secreto = process.env.SESSION_JWT_SECRET;
  test.skip(!secreto, 'Sin SESSION_JWT_SECRET no se puede firmar la sesión de admin.');
  await context.addCookies([
    { name: '__session', value: firmarSesion(secreto ?? ''), url: baseURL, httpOnly: true },
  ]);
}
