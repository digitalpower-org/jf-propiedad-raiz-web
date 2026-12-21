import { expect, test } from '@playwright/test';
import { getRoute } from '../src/i18n/routes';

// El hero de la portada ocupa todo el ancho de la ventana y no tiene esquinas redondeadas.
// No necesita backend: la portada se pinta aunque falten destacadas, servicios y Nosotros.

for (const locale of ['es', 'en'] as const) {
  test.describe(`portada /${locale} | hero`, () => {
    test('el hero ocupa todo el ancho y no tiene esquinas redondeadas', async ({ page }) => {
      await page.goto(`/${locale}`);
      const hero = page.locator('section[aria-labelledby="hero-title"]');
      await expect(hero).toBeVisible();

      const medidas = await hero.evaluate((el) => {
        const caja = el.getBoundingClientRect();
        return {
          x: caja.x,
          ancho: caja.width,
          ventana: document.documentElement.clientWidth,
          radio: getComputedStyle(el).borderTopLeftRadius,
        };
      });

      expect(medidas.x).toBe(0);
      expect(medidas.ancho).toBeCloseTo(medidas.ventana, 0);
      expect(medidas.radio).toBe('0px');
    });

    // Proyectos sobre planos no va en el hero (AC2.6.1): solo Venta y Alquiler.
    test('control: el título y los accesos a Venta y Alquiler siguen dentro del hero', async ({
      page,
    }) => {
      await page.goto(`/${locale}`);
      const hero = page.locator('section[aria-labelledby="hero-title"]');

      await expect(hero.getByRole('heading', { level: 1 })).toBeVisible();
      const accesos = hero.locator('nav a');
      await expect(accesos).toHaveCount(2);
      await expect(accesos.nth(0)).toHaveAttribute('href', getRoute('sale', locale));
      await expect(accesos.nth(1)).toHaveAttribute('href', getRoute('rent', locale));
    });

    test('control: la página no tiene scroll horizontal', async ({ page }) => {
      await page.goto(`/${locale}`);
      await expect(page.locator('section[aria-labelledby="hero-title"]')).toBeVisible();

      const desborda = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );

      expect(desborda).toBe(false);
    });
  });
}
