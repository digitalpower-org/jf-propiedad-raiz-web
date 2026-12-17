import { test, expect } from './helpers/client-ip';

const SLUG = 'apartamento-en-venta-en-quinta-JF-0001';
const FICHA = `/es/propiedad/${SLUG}`;

test.describe('ficha pública', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('el contenido tiene margen lateral en móvil', { tag: '@backend' }, async ({ page }) => {
    await page.goto(FICHA);
    const caja = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
    expect(caja.x).toBeGreaterThanOrEqual(16);
    expect(caja.x + caja.width).toBeLessThanOrEqual(359);
  });

  test('el cambio de idioma usa una ruta relativa', { tag: '@backend' }, async ({ page }) => {
    await page.goto(FICHA);
    const enlace = page.locator('main nav[aria-label="Cambiar idioma"] a');
    await expect(enlace).toHaveAttribute('href', `/en/property/${SLUG}`);
  });

  test('el botón de idioma se separa del pie', { tag: '@backend' }, async ({ page }) => {
    await page.goto(FICHA);
    const enlace = page.locator('main nav[aria-label="Cambiar idioma"] a');
    const pie = page.locator('footer');
    const cajaEnlace = (await enlace.boundingBox())!;
    const cajaPie = (await pie.boundingBox())!;
    expect(cajaPie.y - (cajaEnlace.y + cajaEnlace.height)).toBeGreaterThanOrEqual(24);
    const fondo = (el: Element) => getComputedStyle(el).backgroundColor;
    expect(await enlace.evaluate(fondo)).not.toBe(await pie.evaluate(fondo));
  });

  test('la miga de un arriendo vuelve a alquiler', { tag: '@backend' }, async ({ page }) => {
    await page.goto('/es/alquiler');
    const tarjeta = page.locator('a[href*="/es/propiedad/"]').first();
    await page.goto((await tarjeta.getAttribute('href'))!);
    const miga = page.locator('nav[aria-label="Breadcrumb"] a').nth(1);
    await expect(miga).toHaveAttribute('href', '/es/alquiler');
  });

  test(
    'las características se leen como ficha técnica, con su nombre visible',
    { tag: '@backend' },
    async ({ page }) => {
      await page.goto(FICHA);
      const item = page.locator('main [data-spec="dormitorios"]');
      const nombre = item.locator('dt');
      // Sin tooltip: el nombre se ve siempre, a la izquierda del valor y en la misma fila.
      expect((await nombre.boundingBox())!.width).toBeGreaterThan(40);
      const cajaNombre = (await nombre.boundingBox())!;
      const cajaValor = (await item.locator('dd').boundingBox())!;
      expect(cajaNombre.x).toBeLessThan(cajaValor.x);
      expect(Math.abs(cajaNombre.y - cajaValor.y)).toBeLessThan(cajaValor.height);
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(ancho).toBeLessThanOrEqual(375);
    },
  );
});
