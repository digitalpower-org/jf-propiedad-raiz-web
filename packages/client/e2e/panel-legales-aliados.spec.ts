/**
 * US4.6 y US4.7 — Textos legales y empresas aliadas: del panel al sitio, con backend real (gate 8).
 * El traductor del emulador es el falso (sufijo « (EN)»).
 */
import { expect, test } from '@playwright/test';
import { iniciarSesion } from './helpers/sesion-admin';

test.describe.configure({ retries: 0 });
// Editan documentos únicos: un solo proyecto, para no chocar en paralelo (409).
test.beforeEach(async ({ context, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Solo en el proyecto móvil.');
  await iniciarSesion(context, baseURL ?? 'http://localhost:3001');
});

test(
  'US4.6 | un texto legal editado se publica en español e inglés',
  { tag: '@backend' },
  async ({ page }) => {
    const marca = `Punto de prueba ${Date.now()}`;
    await page.goto('/es/admin/legales');
    await page.getByRole('link', { name: 'Términos y Condiciones de Uso' }).click();

    // Trae el texto que ya muestra el sitio, y los demás puntos se conservan.
    await expect(page.getByLabel('Introducción')).toHaveValue(/en adelante/);
    const antes = await page.getByRole('textbox', { name: 'Título' }).count();
    const aviso = page.getByRole('switch', { name: 'Mostrar el aviso de borrador' });
    await aviso.uncheck();
    await page.getByRole('button', { name: 'Agregar punto' }).click();
    await page.getByRole('textbox', { name: 'Título' }).last().fill(marca);
    await page.getByRole('textbox', { name: 'Texto' }).last().fill('Primero:\n- uno\n- dos');
    await page.getByRole('button', { name: 'Guardar y publicar' }).click();
    await expect(page.getByText('Cambios guardados y publicados')).toBeVisible({ timeout: 20_000 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

    const sitio = await page.context().newPage();
    await sitio.goto('/es/terminos');
    const punto = sitio.locator('main section').filter({ hasText: marca });
    await expect(punto.getByRole('listitem')).toHaveText(['uno', 'dos']);
    await expect(sitio.locator('main section')).toHaveCount(antes + 1);
    await expect(sitio.getByText('borrador preliminar')).toHaveCount(0);
    await sitio.goto('/en/terms');
    await expect(sitio.getByRole('heading', { name: `${marca} (EN)` })).toBeVisible();
    // Lo que no se tocó conserva su traducción revisada.
    await expect(sitio.getByRole('heading', { name: '1. Use of the Site' })).toBeVisible();

    // Se deja como estaba para poder repetir la prueba.
    await aviso.check();
    await page.getByRole('button', { name: `Quitar punto ${antes + 1}` }).click();
    await page.getByRole('button', { name: 'Guardar y publicar' }).click();
    await expect(page.getByText('Cambios guardados y publicados')).toBeVisible({ timeout: 20_000 });
    await sitio.goto('/es/terminos');
    await expect(sitio.getByText('borrador preliminar')).toBeVisible();
    await expect(sitio.getByText(marca)).toHaveCount(0);
  },
);

test(
  'US4.7 | la sección de aliadas aparece con la primera empresa y desaparece sin ninguna',
  { tag: '@backend' },
  async ({ page }) => {
    const sitio = await page.context().newPage();
    const seccion = sitio.getByRole('region', { name: 'Empresas Aliadas' });
    await sitio.goto('/es');
    await expect(seccion).toHaveCount(0);

    await page.goto('/es/admin/aliados');
    await page.getByRole('button', { name: 'Agregar empresa' }).click();
    await page.getByRole('textbox', { name: 'Nombre' }).fill('Empresa de prueba');
    await page.getByRole('textbox', { name: 'Página web' }).fill('www.example.com');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('La portada ya muestra estas empresas')).toBeVisible({
      timeout: 20_000,
    });
    await sitio.goto('/es');
    await expect(seccion.getByRole('link', { name: 'Empresa de prueba' })).toHaveAttribute(
      'href',
      'https://www.example.com/',
    );

    await page.getByRole('button', { name: 'Quitar empresa 1' }).click();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('la portada no muestra la sección')).toBeVisible({
      timeout: 20_000,
    });
    await sitio.goto('/es');
    await expect(seccion).toHaveCount(0);
  },
);
