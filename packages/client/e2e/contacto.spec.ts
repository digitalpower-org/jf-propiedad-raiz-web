import { expect, test } from '@playwright/test';
import { REDES_SOCIALES } from '../src/lib/redes-sociales';

// Contacto (AC5.2.2, AC5.2.3): solo medios de contacto; el formulario de consignación va aparte.

for (const ruta of ['/es/contacto', '/en/contact']) {
  test.describe(ruta, () => {
    test('muestra WhatsApp, el correo con su enlace y las redes del pie', async ({ page }) => {
      await page.goto(ruta);
      const contenido = page.locator('main');

      await expect(contenido.locator('a[href*="wa.me"]')).toBeVisible();
      const correo = contenido.getByRole('link', { name: 'info@jfpropiedadraiz.com' });
      await expect(correo).toBeVisible();
      await expect(correo).toHaveAttribute('href', 'mailto:info@jfpropiedadraiz.com');
      for (const red of REDES_SOCIALES) {
        await expect(contenido.getByRole('link', { name: red.nombre })).toHaveAttribute(
          'href',
          red.url,
        );
      }
    });

    test('no lleva al formulario de consignación', async ({ page }) => {
      await page.goto(ruta);
      const contenido = page.locator('main');
      await expect(contenido.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(contenido.locator('form')).toHaveCount(0);
      await expect(contenido.locator('a[href*="consigne"], a[href*="list-your"]')).toHaveCount(0);
    });
  });
}
