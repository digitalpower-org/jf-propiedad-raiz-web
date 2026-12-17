import { test, expect } from '@playwright/test';

// AC7.1.2: el viewport permite el zoom. Además, `interactive-widget=resizes-content` hace que el
// teclado del móvil encoja el layout en vez de taparlo, y el botón fijo de WhatsApp se aparta
// mientras un campo tiene el foco para no quedar encima de lo que se escribe.

test('AC7.1.2 | viewport con zoom libre y teclado que encoge el layout', async ({ page }) => {
  await page.goto('/es', { waitUntil: 'domcontentloaded' });
  const metas = page.locator('meta[name="viewport"]');
  await expect(metas).toHaveCount(1);
  const content = await metas.getAttribute('content');

  expect(content).toContain('width=device-width');
  expect(content).toContain('initial-scale=1');
  expect(content).toContain('interactive-widget=resizes-content');
  expect(content).not.toMatch(/user-scalable=no|maximum-scale=1\b/);
});

test('WhatsApp fijo se aparta mientras un campo tiene el foco', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });
  const boton = page.getByTestId('whatsapp-flotante');
  await expect(boton).toBeVisible();
  await expect(boton).toHaveCSS('opacity', '1');

  // Campo de prueba fuera de <main>: en móvil los filtros arrancan plegados, y el listado se vuelve a
  // pintar al cargar (se llevaría un campo insertado ahí junto con su foco).
  await page.evaluate(() => {
    const campo = document.createElement('input');
    campo.id = 'campo-prueba-teclado';
    campo.style.position = 'fixed';
    campo.style.top = '0';
    document.body.append(campo);
  });
  await page.locator('#campo-prueba-teclado').focus();
  await expect(boton).toHaveCSS('opacity', '0');
  await expect(boton).toHaveCSS('pointer-events', 'none');
});
