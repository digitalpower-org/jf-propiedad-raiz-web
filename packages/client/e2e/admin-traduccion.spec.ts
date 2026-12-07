/**
 * US0.5 / AC4.1.4 / AC0.5.6 — E2E del editor de inmuebles con backend real (gate 8).
 *
 * Usa el inmueble oculto del seed (JF-0017, `prop-17`) para no tocar lo que ven las pruebas
 * públicas. La sesión de admin se firma con `SESSION_JWT_SECRET`, el mismo secreto con el que el
 * BFF valida la cookie `__session`; el traductor del emulador es el falso (sufijo « (EN)»).
 */
import crypto from 'node:crypto';
import { expect, test, type BrowserContext } from '@playwright/test';

const EDITOR = '/es/admin/propiedades/prop-17';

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

async function iniciarSesion(context: BrowserContext, baseURL: string) {
  const secreto = process.env.SESSION_JWT_SECRET;
  test.skip(!secreto, 'Sin SESSION_JWT_SECRET no se puede firmar la sesión de admin.');
  await context.addCookies([
    { name: '__session', value: firmarSesion(secreto ?? ''), url: baseURL, httpOnly: true },
  ]);
}

test.describe.configure({ retries: 0 });

test(
  'AC0.5.6 | un título «Pendiente» se vuelve a traducir con «Reintentar traducción»',
  { tag: '@backend' },
  async ({ page, context, baseURL }, testInfo) => {
    // Edita un documento compartido: un solo proyecto, para no chocar en paralelo (409).
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Solo en el proyecto móvil.');
    await iniciarSesion(context, baseURL ?? 'http://localhost:3001');
    await page.goto(EDITOR);
    await expect(page.getByText('JF-0017', { exact: true })).toBeVisible();

    const tituloEs = page.getByLabel('Título (español)');
    const tituloEn = page.getByLabel('Título (inglés)');
    const autoTitulo = page.getByRole('switch', { name: 'Traducción automática: Título' });
    const original = await tituloEs.inputValue();
    const nuevo = `Lote oculto de prueba ${Date.now()}`;

    // Bloque del título: su indicador «Inglés: …» y su interruptor.
    const bloqueTitulo = autoTitulo.locator(
      'xpath=ancestor::div[contains(@class,"traduccion")][1]',
    );
    const avisoTitulo = page
      .getByRole('status')
      .filter({ hasText: 'Traducción al inglés pendiente' })
      .filter({ hasText: 'Título' });

    // 1. Con la traducción automática apagada y sin inglés, el título queda «Pendiente».
    await autoTitulo.uncheck();
    await expect(tituloEn.locator('..').locator('..')).toContainText(
      'Traducción automática apagada: escriba el inglés a mano.',
    );
    await tituloEs.fill(nuevo);
    await tituloEn.fill('');
    await page.getByRole('button', { name: 'Guardar sin activar' }).click();
    await expect(page.getByText('Cambios guardados. Sigue oculto.')).toBeVisible({
      timeout: 20_000,
    });
    await expect(bloqueTitulo).toContainText('Inglés: Pendiente');
    // Apagado, no se ofrece reintentar: el inglés se escribe a mano (AC0.5.12).
    await expect(avisoTitulo).toHaveCount(0);

    // 2. Al encender el interruptor aparece el aviso y «Reintentar traducción» lo resuelve.
    await autoTitulo.check();
    await expect(avisoTitulo).toHaveCount(1);
    await avisoTitulo.getByRole('button', { name: 'Reintentar traducción' }).click();

    await expect(tituloEn).toHaveValue(`${nuevo} (EN)`, { timeout: 20_000 });
    await expect(bloqueTitulo).toContainText('Inglés: Actualizada');
    await expect(avisoTitulo).toHaveCount(0);

    // 3. Deja el título como estaba para que la prueba se pueda repetir con los mismos datos.
    await tituloEs.fill(original);
    await tituloEn.fill('');
    await page.getByRole('button', { name: 'Guardar sin activar' }).click();
    await expect(page.getByText('Cambios guardados. Sigue oculto.')).toBeVisible({
      timeout: 20_000,
    });
  },
);
