import { expect, test } from '@playwright/test';

const LOGO = 'img[src*="logo-jfpr"]';
const NOMBRE_MARCA = /^JF Propiedad Raíz$/;

async function imagenCargada(logo: import('@playwright/test').Locator): Promise<boolean> {
  return logo.evaluate(
    (el) => el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0,
  );
}

for (const locale of ['es', 'en'] as const) {
  test.describe(`logo de marca (${locale})`, () => {
    test('navbar: el logo es una imagen cargada y de tamaño legible', async ({ page }) => {
      await page.goto(`/${locale}`);
      const logo = page.locator('nav').first().locator(LOGO).first();
      await expect(logo).toBeVisible();
      expect(await imagenCargada(logo)).toBe(true);
      const alto = (await logo.boundingBox())?.height ?? 0;
      expect(alto).toBeGreaterThanOrEqual(32);
      expect(alto).toBeLessThanOrEqual(56);
    });

    test('footer: muestra el logo como imagen cargada', async ({ page }) => {
      await page.goto(`/${locale}`);
      const logo = page.locator('footer').locator(LOGO).first();
      await expect(logo).toBeVisible();
      expect(await imagenCargada(logo)).toBe(true);
    });

    test('control: el enlace de marca de la navbar tiene nombre accesible único', async ({
      page,
    }) => {
      await page.goto(`/${locale}`);
      const enlace = page
        .locator('nav')
        .first()
        .getByRole('link', { name: /JF Propiedad Raíz/ });
      await expect(enlace.first()).toBeVisible();
      await expect(enlace.first()).toHaveAccessibleName(NOMBRE_MARCA);
    });

    test('control: el footer conserva el nombre de la marca en texto', async ({ page }) => {
      await page.goto(`/${locale}`);
      await expect(page.locator('footer').getByText('JF Propiedad Raíz').first()).toBeVisible();
    });
  });
}

test('el logo que usa el sitio se sirve como WebP liviano (AC7.2.1)', async ({ request }) => {
  const respuesta = await request.get('/images/logo-jfpr.webp');
  expect(respuesta.status()).toBe(200);
  expect(respuesta.headers()['content-type']).toContain('image/webp');
  expect((await respuesta.body()).byteLength).toBeLessThan(15 * 1024);
});

for (const ancho of [320, 375, 414]) {
  test(`control: sin desbordamiento horizontal a ${ancho}px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 });
    await page.goto('/es');
    const desborda = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(desborda).toBe(false);
  });
}

test('móvil 375px: el logo de la navbar sigue visible junto al botón de menú', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/es');
  await expect(page.locator('nav').first().locator(LOGO).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir menú' })).toBeVisible();
});

const MARCA_TEXTO = 'JF Propiedad Raíz';

for (const ancho of [1280, 1366, 1440, 1536]) {
  test.describe(`navbar de escritorio a ${ancho}px: solo logo`, () => {
    test.beforeEach(async ({ page }, testInfo) => {
      test.skip(
        testInfo.project.name !== 'desktop-chromium',
        'se mide solo en el proyecto de escritorio',
      );
      await page.setViewportSize({ width: ancho, height: 800 });
      await page.goto('/es');
    });

    test('la última pieza de la navbar cabe dentro de la ventana', async ({ page }) => {
      const sobra = await page.evaluate(() => {
        const nav = document.querySelector('nav');
        const visibles = Array.from(nav?.querySelectorAll('a, button') ?? []).filter(
          (el) => (el as HTMLElement).offsetParent !== null,
        );
        const ultimo = visibles[visibles.length - 1];
        const derecha = ultimo?.getBoundingClientRect().right ?? 0;
        return Math.round(derecha - document.documentElement.clientWidth);
      });
      expect(sobra).toBeLessThanOrEqual(0);
    });

    test('el enlace de marca ocupa una sola línea', async ({ page }) => {
      const enlace = page.locator('nav').first().locator(`a:has(${LOGO})`).first();
      const alto = (await enlace.boundingBox())?.height ?? 0;
      expect(alto).toBeGreaterThan(0);
      expect(alto).toBeLessThanOrEqual(56);
    });

    test('el nombre en texto no se muestra, solo el logo', async ({ page }) => {
      const nombre = page.locator('nav').first().getByText(MARCA_TEXTO, { exact: true }).first();
      await expect(nombre).toBeHidden();
    });
  });
}

test('móvil 375px: el nombre en texto sigue visible junto al logo', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/es');
  const nombre = page.locator('nav').first().getByText(MARCA_TEXTO, { exact: true }).first();
  await expect(nombre).toBeVisible();
});
