/**
 * US5.1 — detalle de servicio con datos del seed (gate 8).
 * AC5.1.2: detalle técnico (cuerpo) y cotización por WhatsApp con el título del servicio.
 * AC5.1.3: inexistente u HIDDEN → 404. AC5.1.4: sin formulario. US2.7: canonical y hreflang.
 */
import { test, expect } from '@playwright/test';

test.describe('@backend US5.1 detalle de servicio', () => {
  test('muestra título, resumen, cuerpo y cotización por WhatsApp', async ({ page }) => {
    const res = await page.goto('/es/servicios/asesoria-legal');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Asesoría Legal' })).toBeVisible();
    await expect(
      page.getByText('Asesoría legal integral para operaciones inmobiliarias'),
    ).toBeVisible();
    await expect(page.getByText(/abogados especializados en derecho inmobiliario/)).toBeVisible();

    const whatsapp = page.getByRole('link', { name: 'Cotizar por WhatsApp' });
    await expect(whatsapp).toBeVisible();
    const url = new URL((await whatsapp.getAttribute('href')) ?? '');
    expect(url.hostname).toBe('wa.me');
    expect(url.searchParams.get('text')).toContain('Asesoría Legal');

    await expect(page.locator('main form, main input, main textarea')).toHaveCount(0);
  });

  test('en inglés muestra el contenido traducido', async ({ page }) => {
    await page.goto('/en/services/asesoria-legal');
    await expect(page.getByRole('heading', { level: 1, name: 'Legal Advisory' })).toBeVisible();
    await expect(page.getByText(/real estate law specialists/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Get a quote on WhatsApp' })).toBeVisible();
  });

  test('declara canonical, hreflang y descripción, y se indexa', async ({ page }) => {
    await page.goto('/es/servicios/asesoria-legal');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /\/es\/servicios\/asesoria-legal$/,
    );
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
      'href',
      /\/en\/services\/asesoria-legal$/,
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'Asesoría legal integral para operaciones inmobiliarias',
    );
    expect((await page.locator('meta[name="robots"]').getAttribute('content')) ?? '').not.toMatch(
      /noindex/,
    );
  });

  test('un servicio HIDDEN o inexistente responde 404 (AC5.1.3)', async ({ page }) => {
    expect((await page.goto('/es/servicios/tasacion-inmobiliaria'))?.status()).toBe(404);
    expect((await page.goto('/es/servicios/no-existe-xyz'))?.status()).toBe(404);
  });

  test('en 375 px no hay desborde horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/es/servicios/asesoria-legal');
    const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(ancho).toBeLessThanOrEqual(375);
  });
});
