/**
 * Ficha de inmueble: la barra fija de precio en móvil no debe tapar la página.
 * En 375×667 (iPhone SE) ocupa como mucho el 15 % del alto, el cuerpo reserva su altura y
 * el final de la página queda por encima de ella. En escritorio es la tarjeta lateral.
 */
import { test, expect, type Page } from '@playwright/test';

const FICHAS = ['casa-en-rionegro-JF-0019', 'apartamento-en-arriendo-JF-0014'];

async function abrir(page: Page, slug: string) {
  const res = await page.goto(`/es/propiedad/${slug}`, { waitUntil: 'networkidle' });
  test.skip(!res || res.status() >= 400, 'requiere seed del catálogo');
  return page.getByRole('complementary', { name: 'Contactar agente' });
}

for (const slug of FICHAS) {
  test(`@backend barra de precio compacta en móvil (${slug})`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile-chromium', 'solo móvil');
    const barra = await abrir(page, slug);
    const caja = await barra.boundingBox();
    const alto = page.viewportSize()?.height ?? 0;
    expect(caja).not.toBeNull();
    expect(caja!.height).toBeLessThanOrEqual(alto * 0.15);

    // Precio y WhatsApp siguen visibles dentro de la barra, sin salirse por los lados.
    await expect(barra.getByText(/\$\s*[\d.]+/)).toBeVisible();
    const whatsapp = barra.getByRole('link');
    await expect(whatsapp).toBeVisible();
    const boton = await whatsapp.boundingBox();
    expect(boton!.x + boton!.width).toBeLessThanOrEqual(page.viewportSize()!.width);

    // El cuerpo reserva exactamente el alto de la barra y el pie queda por encima de ella.
    const reserva = await page.evaluate(() => parseFloat(document.body.style.paddingBottom));
    expect(Math.abs(reserva - caja!.height)).toBeLessThanOrEqual(1);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const finPie = await page
      .locator('footer')
      .last()
      .evaluate((pie) => pie.getBoundingClientRect().bottom);
    const inicioBarra = (await barra.boundingBox())!.y;
    expect(finPie).toBeLessThanOrEqual(inicioBarra + 1);
  });
}

test('@backend en 320 px el precio no queda bajo el botón', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'solo móvil');
  await page.setViewportSize({ width: 320, height: 568 });
  const barra = await abrir(page, FICHAS[0]!);
  const precio = await barra.getByText(/\$\s*[\d.]+/).boundingBox();
  const boton = await barra.getByRole('link').boundingBox();
  expect(precio!.x + precio!.width).toBeLessThanOrEqual(boton!.x);
  expect(boton!.x + boton!.width).toBeLessThanOrEqual(320);
});

test('@backend en escritorio la barra es la tarjeta lateral, no fija', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'solo escritorio');
  const barra = await abrir(page, FICHAS[0]!);
  await expect(barra).toBeVisible();
  expect(await barra.evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
  expect(await page.evaluate(() => document.body.style.paddingBottom)).toBe('');
});
