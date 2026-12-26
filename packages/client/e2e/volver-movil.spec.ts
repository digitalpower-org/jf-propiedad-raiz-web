/** AC2.1.10: chevron «Volver» de celulares, bajo el logo o a la izquierda de las migas. */
import { test, expect } from './helpers/client-ip';

const FICHA = '/es/propiedad/apartamento-en-venta-en-quinta-JF-0001';
const VOLVER = /^Volver a /;

test.describe('AC2.1.10 | en celular', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  for (const ruta of ['/es/venta', '/es/alquiler', '/es/servicios', '/es/contacto']) {
    test(`${ruta} vuelve a la portada`, { tag: '@backend' }, async ({ page }) => {
      await page.goto(ruta);
      const volver = page.getByRole('link', { name: 'Volver a Inicio' });
      const caja = (await volver.boundingBox())!;
      expect(caja.width).toBeGreaterThanOrEqual(44);
      expect(caja.height).toBeGreaterThanOrEqual(44);
      const titulo = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
      expect(caja.y + caja.height).toBeLessThanOrEqual(titulo.y);
      await volver.click();
      await expect(page).toHaveURL(/\/es$/);
    });
  }

  test('la portada no lo tiene', async ({ page }) => {
    await page.goto('/es');
    await expect(page.getByRole('link', { name: VOLVER })).toHaveCount(0);
  });

  test('un servicio vuelve a Servicios', { tag: '@backend' }, async ({ page }) => {
    await page.goto('/es/servicios/asesoria-legal');
    await page.getByRole('link', { name: 'Volver a Servicios' }).click();
    await expect(page).toHaveURL(/\/es\/servicios$/);
  });

  test(
    'la ficha abierta por enlace directo vuelve a su listado, a la izquierda de las migas',
    { tag: '@backend' },
    async ({ page }) => {
      await page.goto(FICHA);
      const volver = page.getByRole('link', { name: 'Volver a Venta' });
      const caja = (await volver.boundingBox())!;
      const miga = (await page.locator('nav[aria-label="Breadcrumb"] a').first().boundingBox())!;
      expect(caja.x + caja.width).toBeLessThanOrEqual(miga.x);
      const centro = (c: { y: number; height: number }) => c.y + c.height / 2;
      expect(Math.abs(centro(caja) - centro(miga))).toBeLessThanOrEqual(2);
      await volver.click();
      await expect(page).toHaveURL(/\/es\/venta$/);
    },
  );

  test(
    'desde un listado filtrado, la ficha vuelve con los filtros puestos',
    { tag: '@backend' },
    async ({ page }) => {
      await page.goto('/es/venta?tipo=APARTAMENTO');
      const conNavigation = await page.evaluate(() => 'navigation' in window);
      test.skip(!conNavigation, 'Sin Navigation API se usa el enlace normal');
      await page.getByRole('link', { name: 'Detalles de la propiedad' }).first().click();
      await expect(page).toHaveURL(/\/propiedad\//);
      await page.getByRole('link', { name: 'Volver a Venta' }).click();
      await expect(page).toHaveURL(/\/es\/venta\?tipo=APARTAMENTO$/);
    },
  );
});

test.describe('AC2.1.10 | desde 768 px', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  for (const ruta of ['/es/venta', '/es/servicios/asesoria-legal', FICHA]) {
    test(`${ruta} no lo muestra`, { tag: '@backend' }, async ({ page }) => {
      await page.goto(ruta);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: VOLVER })).toHaveCount(0);
    });
  }
});
