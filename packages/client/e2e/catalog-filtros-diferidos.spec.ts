import { test, expect } from '@playwright/test';

// PERFORMANCE.md §10.6: los filtros del listado (Mantine) se cargan después de hidratar y, mientras
// tanto, CatalogClient reserva su alto. Si la barra de filtros cambia de alto y la reserva no, la
// grilla salta: esta prueba mide ese salto (CLS) en los cortes de Filters.module.css.

const ANCHOS = [320, 412, 640, 641, 1024, 1025, 1440];

for (const ancho of ANCHOS) {
  test(`filtros diferidos sin salto de la grilla a ${ancho}px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((lista) => {
        for (const e of lista.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[]) {
          if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('section[aria-labelledby="filtros-titulo"]')).toBeVisible();
    await page.waitForTimeout(300);

    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls).toBeLessThan(0.01);
  });
}
