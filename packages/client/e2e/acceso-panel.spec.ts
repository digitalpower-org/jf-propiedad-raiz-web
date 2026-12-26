/** AC1.5.9: ir del panel al sitio público y volver sin ingresar de nuevo. */
import { expect, test } from '@playwright/test';
import { iniciarSesion } from './helpers/sesion-admin';

test('sin sesión, el enlace del pie muestra el login', async ({ page }) => {
  await page.goto('/es');
  await page.getByRole('link', { name: 'Acceso administrador' }).click();
  await expect(page).toHaveURL(/\/es\/admin\/login$/);
});

test(
  'con sesión, se va al sitio y se vuelve al panel sin ingresar',
  { tag: '@backend' },
  async ({ page, context, baseURL }) => {
    await iniciarSesion(context, baseURL ?? 'http://localhost:3001');
    await page.goto('/es/admin');
    const menu = page.getByLabel('Abrir menú del panel');
    if (await menu.isVisible()) await menu.click();
    await page.getByRole('link', { name: 'Ver el sitio' }).click();
    await expect(page).toHaveURL(/\/es$/);
    await page.goto('/es/servicios');
    await page.getByRole('link', { name: 'Acceso administrador' }).click();
    await expect(page).toHaveURL(/\/es\/admin$/);
    await expect(page.getByRole('heading', { name: 'Panel de Administración' })).toBeVisible();
  },
);
