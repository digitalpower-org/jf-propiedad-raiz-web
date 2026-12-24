/**
 * AC1.7.13 / AC2.4.12 — E2E con backend real (gate 8): el enlace de Google Maps se escribe en el
 * panel, se ve en la ficha pública y desaparece al vaciarlo.
 *
 * Crea su propio inmueble para no tocar los del seed que ven las demás pruebas, y lo elimina.
 */
import { expect, test } from '@playwright/test';
import { iniciarSesion } from './helpers/sesion-admin';

test.describe.configure({ retries: 0 });

const ENLACE = 'https://maps.app.goo.gl/AbCdEf123456';

test(
  'AC2.4.12 | el enlace de Google Maps va del panel a la ficha y se puede quitar',
  { tag: '@backend' },
  async ({ page, context, baseURL }) => {
    await iniciarSesion(context, baseURL ?? 'http://localhost:3001');
    await page.goto('/es/admin/propiedades');

    const creado = await page.evaluate(async () => {
      const respuesta = await fetch('/api/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operacion: 'VENTA',
          tipo: 'FINCA',
          titulo: { es: 'Finca con ubicación', en: 'Farm with location', autoTranslate: false },
          departamento: 'Antioquia',
          municipio: 'Rionegro',
          precio: 450000000,
        }),
      });
      return (await respuesta.json()).data as { id: string; slug: string };
    });

    const guardar = page.getByRole('button', { name: 'Guardar sin activar' });
    const guardado = page.getByText('Cambios guardados. Sigue oculto.');
    const campo = page.getByLabel('Enlace de Google Maps');
    const pin = page.getByRole('link', { name: 'Ver en el mapa (Google Maps)' });

    await page.goto(`/es/admin/propiedades/${creado.id}`);
    await campo.fill('https://ejemplo.com/maps');
    await guardar.click();
    await expect(page.getByText(/Use un enlace de Google Maps/)).toBeVisible();
    await expect(guardado).toBeHidden();

    await campo.fill(ENLACE);
    await guardar.click();
    await expect(guardado).toBeVisible();
    await page.reload();
    await expect(campo).toHaveValue(ENLACE);

    // La misma ficha que ve el público, desde la vista previa del editor.
    await page.getByRole('tab', { name: 'Ver ficha' }).click();
    await expect(pin).toHaveAttribute('href', ENLACE);

    await page.getByRole('tab', { name: 'Editar' }).click();
    await campo.fill('');
    await guardar.click();
    await expect(guardado).toBeVisible();
    await page.reload();
    await expect(campo).toHaveValue('');
    await page.getByRole('tab', { name: 'Ver ficha' }).click();
    await expect(page.getByRole('heading', { name: 'Finca con ubicación' })).toBeVisible();
    await expect(pin).toHaveCount(0);

    await page.evaluate((id) => fetch(`/api/properties/${id}`, { method: 'DELETE' }), creado.id);
  },
);

test(
  'AC2.4.12 | la ficha pública muestra «Ver en el mapa» solo si hay enlace, en los dos idiomas',
  { tag: '@backend' },
  async ({ page }) => {
    for (const [ruta, nombre] of [
      ['/es/propiedad', 'Ver en el mapa (Google Maps)'],
      ['/en/property', 'View on map (Google Maps)'],
    ] as const) {
      await page.goto(`${ruta}/apartamento-en-venta-en-quinta-JF-0001`);
      const pin = page.getByRole('link', { name: nombre });
      await expect(pin).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\//);
      await expect(pin).toHaveAttribute('target', '_blank');
      const caja = await pin.boundingBox();
      expect(Math.min(caja?.width ?? 0, caja?.height ?? 0)).toBeGreaterThanOrEqual(44);
    }
    await page.goto('/es/propiedad/lote-urbano-en-copacabana-JF-0011');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver en el mapa (Google Maps)' })).toHaveCount(0);
  },
);

test(
  'en escritorio el precio, el mapa y las características van en un solo recuadro',
  { tag: '@backend' },
  async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/es/propiedad/apartamento-en-venta-en-quinta-JF-0001');
    const cajas = await Promise.all(
      [
        page.getByRole('complementary', { name: 'Contactar agente' }),
        page.getByRole('link', { name: 'Ver en el mapa (Google Maps)' }),
        page.locator('main [data-spec="areaConstruida"]'),
      ].map(async (parte) => (await parte.boundingBox())!),
    );
    const [precio, mapa, area] = cajas;
    // Mismo ancho interior y en este orden, de arriba abajo.
    expect(new Set(cajas.map((c) => Math.round(c.x))).size).toBe(1);
    expect(new Set(cajas.map((c) => Math.round(c.width))).size).toBe(1);
    expect(precio!.y + precio!.height).toBeLessThanOrEqual(mapa!.y);
    expect(mapa!.y + mapa!.height).toBeLessThanOrEqual(area!.y);
  },
);
