import { expect, test, type Page, type ViewportSize } from '@playwright/test';

// Video de fondo de la portada (AC7.3.11): llega después de la primera carga y nunca con mala señal.

const HERO = 'section[aria-labelledby="hero-title"]';

const esCelular = (viewport: ViewportSize | null) => (viewport?.width ?? 0) < 641;

function anotarPeticiones(page: Page) {
  const rutas: string[] = [];
  page.on('request', (peticion) => rutas.push(new URL(peticion.url()).pathname));
  return rutas;
}

test('el video se pide después de todo lo de la primera carga y se reproduce', async ({ page }) => {
  await page.goto('/es');
  const video = page.locator(`${HERO} video`);
  await expect(video).toHaveAttribute('data-visible', 'true', { timeout: 15_000 });

  const tiempos = await page.evaluate(() => {
    const [carga] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const recursos = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const inicio = Math.min(
      ...recursos.filter((r) => r.name.includes('/videos/')).map((r) => r.startTime),
    );
    return {
      carga: carga?.loadEventEnd ?? Infinity,
      inicio,
      enCurso: recursos
        .filter((r) => !r.name.includes('/videos/'))
        .filter((r) => r.startTime < inicio && r.responseEnd > inicio)
        .map((r) => r.name),
    };
  });
  expect(tiempos.inicio).toBeGreaterThan(tiempos.carga);
  expect(tiempos.enCurso).toEqual([]);
});

test('en el celular se usa la versión ligera; en el computador, la completa', async ({
  page,
  viewport,
}) => {
  await page.goto('/es');
  const esperado = esCelular(viewport) ? 'hero-movil.mp4' : 'hero.mp4';
  await expect(page.locator(`${HERO} video source`)).toHaveAttribute('src', `/videos/${esperado}`);
});

test('en el celular con mala señal no se pide el video y queda la imagen', async ({
  page,
  viewport,
}) => {
  test.skip(!esCelular(viewport), 'La regla de la señal es del celular');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      value: { effectiveType: '3g', downlink: 0.7, saveData: false },
    });
  });
  const rutas = anotarPeticiones(page);
  await page.goto('/es', { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  expect(rutas.filter((ruta) => ruta.startsWith('/videos/'))).toEqual([]);
  await expect(page.locator(`${HERO} img`).first()).toBeVisible();
});
