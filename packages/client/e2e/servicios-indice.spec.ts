/**
 * US5.1 — índice de servicios con datos del seed (gate 8).
 * AC5.1.1: una tarjeta por servicio ACTIVE ordenada por `orden`, con enlace al detalle.
 * US2.7 / AC0.4.5: canonical y robots del índice; el sitemap lista cada servicio en los idiomas
 * en que está traducido completo. El seed trae dos ACTIVE traducidos y uno HIDDEN.
 */
import { test, expect } from '@playwright/test';

const ACTIVOS = ['asesoria-legal', 'administracion'];
const OCULTO = 'tasacion-inmobiliaria';

test.describe('@backend US5.1 índice de servicios', () => {
  test('en español lista los servicios activos en orden, con enlace al detalle', async ({
    page,
  }) => {
    await page.goto('/es/servicios');
    await expect(page.getByRole('heading', { level: 1, name: 'Servicios' })).toBeVisible();
    const lista = page.getByTestId('servicios-lista');
    await expect(lista).toBeVisible();
    const hrefs = await lista
      .getByRole('link')
      .evaluateAll((enlaces) => enlaces.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(ACTIVOS.map((slug) => `/es/servicios/${slug}`));
    await expect(lista.getByTestId('servicio-resumen').first()).toBeVisible();
    await expect(lista).not.toContainText('Tasación');
  });

  test('en inglés enlaza a /en/services', async ({ page }) => {
    await page.goto('/en/services');
    const hrefs = await page
      .getByTestId('servicios-lista')
      .getByRole('link')
      .evaluateAll((enlaces) => enlaces.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(ACTIVOS.map((slug) => `/en/services/${slug}`));
  });

  test('el índice es indexable y declara canonical y hreflang', async ({ page }) => {
    await page.goto('/es/servicios');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/es\/servicios$/);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
      'href',
      /\/en\/services$/,
    );
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robots ?? '').not.toMatch(/noindex/);
  });

  test('el sitemap lista cada servicio traducido en español e inglés', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    for (const slug of ACTIVOS) {
      expect(xml).toContain(`/es/servicios/${slug}</loc>`);
      expect(xml).toContain(`/en/services/${slug}</loc>`);
    }
    expect(xml).not.toContain(OCULTO);
  });
});
