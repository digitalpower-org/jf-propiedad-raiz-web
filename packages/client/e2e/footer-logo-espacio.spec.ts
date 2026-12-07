import { test, expect, type Page } from '@playwright/test';

const MARGEN_LATERAL_MIN = 16;
const MARGEN_VERTICAL_MIN = 24;

async function medirFooter(page: Page) {
  await page.goto('/es');
  const footer = page.getByRole('contentinfo');
  await footer.scrollIntoViewIfNeeded();
  const cajaFooter = await footer.boundingBox();
  const cajaLogo = await footer.locator('img').first().boundingBox();
  const cajaUltimo = await footer.locator('a').last().boundingBox();
  if (!cajaFooter || !cajaLogo || !cajaUltimo) {
    throw new Error('No se pudo medir el footer, el logo o el último enlace');
  }
  return { cajaFooter, cajaLogo, cajaUltimo };
}

for (const ancho of [375, 1280]) {
  test.describe(`footer a ${ancho}px: espacio alrededor del logo`, () => {
    test.use({ viewport: { width: ancho, height: 800 } });

    test('el logo no toca el borde superior del footer', async ({ page }) => {
      const { cajaFooter, cajaLogo } = await medirFooter(page);
      expect(cajaLogo.y - cajaFooter.y).toBeGreaterThanOrEqual(MARGEN_VERTICAL_MIN);
    });

    test('el último texto no toca el borde inferior del footer', async ({ page }) => {
      const { cajaFooter, cajaUltimo } = await medirFooter(page);
      const holgura = cajaFooter.y + cajaFooter.height - (cajaUltimo.y + cajaUltimo.height);
      expect(holgura).toBeGreaterThanOrEqual(MARGEN_VERTICAL_MIN);
    });

    if (ancho === 375) {
      test('el logo no toca el borde izquierdo del footer', async ({ page }) => {
        const { cajaFooter, cajaLogo } = await medirFooter(page);
        expect(cajaLogo.x - cajaFooter.x).toBeGreaterThanOrEqual(MARGEN_LATERAL_MIN);
      });
    }
  });
}
