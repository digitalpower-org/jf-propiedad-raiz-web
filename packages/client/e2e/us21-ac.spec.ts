/**
 * US2.1 - Pestañas independientes (Catálogo)
 * AC2.1.1, AC2.1.2, AC2.1.4, AC2.1.5, AC2.1.6, AC2.1.7
 * Proyecto: desktop-chromium para tests de visibilidad; mobile-chromium para tests de DOM/axe
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// AC2.1.1: Menú principal con accesos a Venta, Alquiler, Proyectos, Servicios y selector de idioma
// En desktop los accesos son visibles; en mobile están ocultos (falta implementación hamburger menu)
test.describe('AC2.1.1 | Menú principal - desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('tiene accesos a Venta, Alquiler, Proyectos, Servicios y selector de idioma', async ({
    page,
  }) => {
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });

    const nav = page.locator('nav');

    // Verificar accesos principales en navbar (desktop)
    await expect(nav.getByRole('link', { name: /venta|for sale/i })).toBeVisible();
    await expect(nav.getByRole('link', { name: /alquiler|for rent/i })).toBeVisible();
    await expect(nav.getByRole('link', { name: /proyectos|projects/i })).toBeVisible();
    await expect(nav.getByRole('link', { name: /servicios|services/i })).toBeVisible();

    // Verificar selector de idioma (LanguageSwitcher)
    await expect(nav.getByRole('link', { name: /view in english|ver en español/i })).toBeVisible();

    // Verificar que el logo permanece visible
    await expect(nav.getByRole('link', { name: /JF Propiedad Raíz/i })).toBeVisible();
  });
});

// AC2.1.1 mobile: verificar que los enlaces existen en DOM aunque ocultos por CSS
test('AC2.1.1 | Menú principal - enlaces existen en DOM en mobile (CSS display:none)', async ({
  page,
}) => {
  await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });

  // En mobile viewport, los links están en el DOM pero con display:none
  // Usamos selectores CSS directos que encuentran elementos independientemente de visibilidad
  const links = [
    page.locator('nav a[href*="/es/venta"]'),
    page.locator('nav a[href*="/es/alquiler"]'),
    page.locator('nav a[href*="/es/proyectos"]'),
    page.locator('nav a[href*="/es/servicios"]'),
  ];

  for (const link of links) {
    await expect(link).toHaveCount(1); // Existe en DOM
    // No visible por CSS (falta hamburger menu)
  }

  await expect(page.locator('nav').getByRole('link', { name: /JF Propiedad Raíz/i })).toBeVisible();
});

// AC2.1.2: Filtros se resetean al cambiar pestaña
test('AC2.1.2 | Cambio de pestaña resetea filtros y parámetros', async ({ page }) => {
  await page.goto('/es/venta?page=2&tipo=CASA', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/venta\?page=2&tipo=CASA/);

  // En mobile, el enlace está dentro del menú hamburguesa, así que primero abrimos el menú
  const isMobile = page.viewportSize()?.width && page.viewportSize()!.width < 1200;
  if (isMobile) {
    const menuButton = page.locator('nav').getByRole('button', { name: /abrir menú|open menu/i });
    await expect(menuButton).toBeVisible();
    await menuButton.click();
  }

  await page
    .locator('nav')
    .getByRole('link', { name: /alquiler|for rent/i })
    .click();

  await expect(page).toHaveURL('/es/alquiler');
  await expect(page).not.toHaveURL(/page=2/);
  await expect(page).not.toHaveURL(/tipo=CASA/);
});

// AC2.1.3: Inmueble aparece solo en pestaña de su operación
// NOTA: Requiere datos de catálogo (MT2.4 seed). Simulable con page.route mock del API.
test.skip('AC2.1.3 | Inmueble aparece solo en pestaña de su operación (requiere seed MT2.4)', async ({
  page,
}) => {
  // Simulación con mock de API:
  // await page.route('**/api/catalog/properties*', route => {
  //   const cursor = new URL(route.request().url()).searchParams.get('cursor');
  //   // Filtrar por operacion=VENTA vs ALQUILER
  // });
  // Verificar que en /es/venta solo aparecen VENTA y en /es/alquiler solo ALQUILER
});

// AC2.1.4-2.1.7: Tests de menú hamburguesa - solo en mobile
test.describe.configure({ retries: 0 });
test.describe('AC2.1.4-2.1.7 | Menú hamburguesa - solo mobile', () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true });

  // AC2.1.4: Mobile < 768px → menú hamburguesa con label accesible
  test('AC2.1.4 | Mobile 375px: accesos detrás de botón menú con label "Abrir menú"', async ({
    page,
  }) => {
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });

    const viewport = page.viewportSize();
    expect(viewport?.width).toBe(375);

    await expect(
      page.locator('nav').getByRole('link', { name: /JF Propiedad Raíz/i }),
    ).toBeVisible();

    // Los accesos NO están en línea (están ocultos detrás del menú)
    const ventaLink = page.locator('nav').getByRole('link', { name: /venta|for sale/i });
    await expect(ventaLink).toBeHidden();

    // Existe botón de menú con nombre accesible
    const menuButton = page.locator('nav').getByRole('button', { name: /abrir menú|open menu/i });
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect(menuButton).toHaveAttribute('aria-label', /abrir menú|open menu/i);
  });

  // AC2.1.5: Click en botón menú → panel con accesos y área táctil ≥ 44×44
  test('AC2.1.5 | Panel desplegable tiene accesos con área táctil ≥ 44×44px', async ({ page }) => {
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });

    const menuButton = page.locator('nav').getByRole('button', { name: /abrir menú|open menu/i });
    // El clic puede llegar antes de que React hidrate el botón y se pierde: se reintenta
    // hasta que aria-expanded sea "true" (sin segundo clic si el menú ya se abrió).
    await expect(async () => {
      if ((await menuButton.getAttribute('aria-expanded')) !== 'true') await menuButton.click();
      await expect(menuButton).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
    }).toPass({ timeout: 10000 });

    const panel = page.locator(
      'nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]',
    );
    await expect(panel).toBeVisible({ timeout: 10000 });

    const links = panel.getByRole('link');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const link = links.nth(i);
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  });

  // AC2.1.6: Panel se cierra al navegar, con botón cerrar, Escape, click fuera
  test('AC2.1.6 | Panel se cierra: navegar, botón cerrar, Escape, click fuera', async ({
    page,
  }) => {
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });
    const menuButton = page.locator('nav').getByRole('button', { name: /abrir menú|open menu/i });
    // El clic puede llegar antes de que React hidrate el botón y se pierde: se reintenta
    // hasta que aria-expanded sea "true" (sin segundo clic si el menú ya se abrió).
    const abrirMenu = () =>
      expect(async () => {
        if ((await menuButton.getAttribute('aria-expanded')) !== 'true') await menuButton.click();
        await expect(menuButton).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
      }).toPass({ timeout: 10000 });

    // Caso 1: Cerrar al navegar a un acceso
    await abrirMenu();
    await expect(
      page.locator('nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]'),
    ).toBeVisible();
    await page
      .locator('nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]')
      .getByRole('link', { name: /alquiler|for rent/i })
      .click();
    await expect(page).toHaveURL('/es/alquiler');
    await expect(
      page.locator('nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]'),
    ).toBeHidden();

    // Caso 2: Cerrar con botón cerrar
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });
    await abrirMenu();
    const closeButton = page
      .locator('nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]')
      .getByRole('button', { name: /cerrar|close/i });
    await expect(closeButton).toBeVisible();
    await closeButton.click();
    await expect(
      page.locator('nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]'),
    ).toBeHidden();

    // Caso 3: Cerrar con Escape
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });
    await abrirMenu();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]'),
    ).toBeHidden();

    // Caso 4: Cerrar al tocar fuera
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });
    await abrirMenu();
    await page.mouse.click(10, 10);
    await expect(
      page.locator('nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]'),
    ).toBeHidden();
  });

  // AC2.1.7: aria-expanded, foco, no scroll fondo, foco vuelve al botón
  test('AC2.1.7 | Panel: aria-expanded, foco trap, no scroll fondo, foco regresa', async ({
    page,
  }) => {
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });
    const menuButton = page.locator('nav').getByRole('button', { name: /abrir menú|open menu/i });
    // El clic puede llegar antes de que React hidrate el botón y se pierde: se reintenta
    // hasta que aria-expanded sea "true" (sin segundo clic si el menú ya se abrió).
    const abrirMenu = () =>
      expect(async () => {
        if ((await menuButton.getAttribute('aria-expanded')) !== 'true') await menuButton.click();
        await expect(menuButton).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
      }).toPass({ timeout: 10000 });

    await abrirMenu();

    // Wait for aria-expanded to update
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true', { timeout: 10000 });

    const panel = page.locator(
      'nav [role="dialog"], nav .mobile-menu-panel, nav [data-mobile-menu]',
    );
    const firstFocusable = panel.locator('a, button, [tabindex]:not([tabindex="-1"])').first();
    await expect(firstFocusable).toBeFocused();

    const bodyOverflow = await page.evaluate(() => getComputedStyle(document.body).overflow);
    expect(['hidden', 'clip']).toContain(bodyOverflow);

    await page.keyboard.press('Escape');
    await expect(menuButton).toBeFocused();
  });
});

// Barra móvil: solo logo y botón de menú; idioma y WhatsApp viven en el panel
test.describe('Navbar móvil | barra colapsada', () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true });

  const idioma = /view in english|ver en español/i;

  for (const width of [320, 375, 414]) {
    test(`${width}px: botón de menú a la derecha, en la misma fila que el logo`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 667 });
      await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });

      const nav = page.locator('nav');
      const logo = nav.getByRole('link', { name: /JF Propiedad Raíz/i });
      const boton = nav.getByRole('button', { name: /abrir menú|open menu/i });
      await expect(logo).toBeVisible();
      await expect(boton).toBeVisible();

      const cajaLogo = (await logo.boundingBox())!;
      const cajaBoton = (await boton.boundingBox())!;
      const centroLogo = cajaLogo.y + cajaLogo.height / 2;
      const centroBoton = cajaBoton.y + cajaBoton.height / 2;

      // Margen derecho de la barra: como mucho 24px
      expect(width - (cajaBoton.x + cajaBoton.width)).toBeLessThanOrEqual(24);
      expect(Math.abs(centroLogo - centroBoton)).toBeLessThanOrEqual(8);
    });
  }

  test('sin selector de idioma ni WhatsApp en la barra', async ({ page }) => {
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });

    const nav = page.locator('nav');
    await expect(nav.getByRole('button', { name: /abrir menú|open menu/i })).toBeVisible();
    await expect(nav.getByRole('link', { name: idioma })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: /whatsapp/i })).toHaveCount(0);
  });

  test('el panel muestra el selector de idioma y WhatsApp', async ({ page }) => {
    await page.goto('/es/venta', { waitUntil: 'domcontentloaded' });

    const boton = page.locator('nav').getByRole('button', { name: /abrir menú|open menu/i });
    await expect(async () => {
      if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click();
      await expect(boton).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
    }).toPass({ timeout: 10000 });

    const panel = page.locator('nav [role="dialog"]');
    await expect(panel.getByRole('link', { name: idioma })).toBeVisible();
    await expect(panel.getByRole('link', { name: /whatsapp/i })).toBeVisible();
  });
});

// ===== AXE ACCESSIBILITY TESTS =====

const ACCESSIBILITY_PAGES = [
  { path: '/es', name: 'Home' },
  { path: '/es/aviso-de-privacidad', name: 'Aviso de privacidad' },
  { path: '/es/politica-de-tratamiento-de-datos', name: 'Política de tratamiento de datos' },
  { path: '/es/terminos', name: 'Términos y condiciones' },
];

for (const { path: pagePath, name } of ACCESSIBILITY_PAGES) {
  test(`AC-AXE | ${name} (${pagePath}) — sin violaciones critical/serious`, async ({ page }) => {
    await page.goto(pagePath, { waitUntil: 'domcontentloaded' });

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const criticalSerious = accessibilityScanResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );

    if (criticalSerious.length > 0) {
      // Print detailed violation info including selector and HTML
      for (const v of criticalSerious) {
        console.log(`=== VIOLATION: ${(v.impact ?? 'unknown').toUpperCase()} ===`);
        console.log(`Rule: ${v.id}`);
        console.log(`Description: ${v.description}`);
        console.log(`Help: ${v.helpUrl}`);
        console.log(`Nodes affected: ${v.nodes.length}`);
        for (const node of v.nodes) {
          console.log(`  Selector: ${node.target.join(' > ')}`);
          console.log(`  HTML: ${node.html?.substring(0, 200)}...`);
        }
      }

      const details = criticalSerious
        .map(
          (v) =>
            `${(v.impact ?? 'unknown').toUpperCase()}: ${v.description} (${v.helpUrl}) — Nodos: ${v.nodes.length}`,
        )
        .join('\n');
      throw new Error(`Violaciones de accesibilidad en ${name} (${pagePath}):\n${details}`);
    }
  });
}
