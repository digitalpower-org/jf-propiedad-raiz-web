import { expect, test } from '@playwright/test';

/**
 * AC7.1.10: el sitio es solo claro. Algunos navegadores de celular recolorean las páginas cuando el
 * sistema está en modo oscuro; `only light` les pide no hacerlo.
 */
const RUTAS = ['/es', '/es/alquiler', '/es/contacto', '/es/admin/login', '/en'];

for (const ruta of RUTAS) {
  test(`AC7.1.10: ${ruta} declara que es solo clara`, async ({ page }) => {
    await page.goto(ruta);
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute(
      'content',
      'only light',
    );
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme))
      .toMatch(/^(only light|light only)$/);
  });
}

test('AC7.1.10: el modo oscuro automático de Chrome no cambia los colores', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'El modo oscuro automático es de Chromium');
  const cdp = await page.context().newCDPSession(page);
  await page.goto('/es/contacto');
  const titulo = page.getByRole('heading', { level: 1 });
  await expect(titulo).toBeVisible();
  const caja = await titulo.boundingBox();
  if (!caja) throw new Error('El título no tiene caja');
  // Fondo liso junto al título: con el modo forzado pasaría de crema a casi negro.
  const clip = { x: 2, y: caja.y, width: 4, height: 4 };

  const normal = await page.screenshot({ clip });
  await page.emulateMedia({ colorScheme: 'dark' });
  await cdp.send('Emulation.setAutoDarkModeOverride', { enabled: true });
  const forzado = await page.screenshot({ clip });

  expect(forzado.equals(normal)).toBe(true);
});
