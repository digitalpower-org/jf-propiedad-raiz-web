import { expect, test, type Locator, type Page } from '@playwright/test';

// Gate 7 (sin backend): /api/properties se simula en el navegador.
// Tarjeta de inmueble (estética editorial): sin insignia «Nuevo»; «Destacada» rectangular anclada
// a su tarjeta (sin depender del hover). Título a 18 px, hasta 2 líneas y con la altura de dos
// líneas reservada para alinear las tarjetas.

const API = '**/api/properties**';

const TITULO_LARGO =
  'Casa campestre con piscina, kiosco, zona BBQ y vista panorámica al valle de Rionegro con amplios jardines';

const card = (n: number, titulo: string, createdAt: string) => ({
  id: `p${n}`,
  codigo: `JF-${String(n).padStart(4, '0')}`,
  slug: `inmueble-${n}`,
  operacion: 'VENTA',
  tipo: 'CASA',
  titulo: { es: titulo, en: titulo },
  precio: 300000000 + n,
  departamento: 'Antioquia',
  municipio: 'Medellín',
  destacada: n === 1,
  createdAt,
});

const VIEJA = '2020-01-01T00:00:00.000Z';

async function abrir(page: Page) {
  const ahora = new Date().toISOString();
  const items = [
    card(1, 'Casa nueva', ahora),
    card(2, TITULO_LARGO, VIEJA),
    card(3, 'Casa corta', VIEJA),
  ];
  await page.route(API, async (route) => {
    const destacada = new URL(route.request().url()).searchParams.get('destacada') === 'true';
    await route.fulfill({
      json: {
        success: true,
        data: { items: items.filter((i) => i.destacada === destacada), nextCursor: null },
      },
    });
  });
  await page.goto('/es/venta', { waitUntil: 'networkidle' });
  await page.mouse.move(0, 0); // ninguna tarjeta con hover
}

const tarjetas = (page: Page) => page.locator('article:has(a[href*="/propiedad/"])');
const titulo = (tarjeta: Locator) => tarjeta.locator('h3[class*="title"]');
const insignia = (tarjeta: Locator) => tarjeta.locator('[class*="featuredBadge"]');

test.describe('tarjeta de inmueble | insignias y título', () => {
  test('ninguna tarjeta lleva la insignia «Nuevo», aunque el inmueble sea reciente', async ({
    page,
  }) => {
    await abrir(page);
    await expect(tarjetas(page).nth(0)).toBeVisible();
    await expect(page.locator('main [class*="newBadge"]')).toHaveCount(0);
    await expect(page.locator('main').getByText('Nuevo', { exact: true })).toHaveCount(0);
  });

  test('la insignia «Destacada» queda dentro de su tarjeta, sin hover y recta', async ({
    page,
  }) => {
    await abrir(page);
    const tarjeta = tarjetas(page).nth(0);
    await expect(insignia(tarjeta)).toBeVisible();
    expect(await insignia(tarjeta).evaluate((el) => getComputedStyle(el).borderRadius)).toBe('0px');
    const t = await tarjeta.boundingBox();
    const b = await insignia(tarjeta).boundingBox();
    expect(t).not.toBeNull();
    expect(b).not.toBeNull();
    if (!t || !b) return;
    expect(b.x).toBeGreaterThanOrEqual(t.x - 1);
    expect(b.y).toBeGreaterThanOrEqual(t.y - 1);
    expect(b.x + b.width).toBeLessThanOrEqual(t.x + t.width + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(t.y + t.height + 1);
  });

  test('el título se muestra a 18 px', async ({ page }) => {
    await abrir(page);
    const tamano = await titulo(tarjetas(page).nth(1)).evaluate(
      (el) => getComputedStyle(el).fontSize,
    );
    expect(tamano).toBe('18px');
  });

  test('el título admite hasta dos líneas', async ({ page }) => {
    await abrir(page);
    const clamp = await titulo(tarjetas(page).nth(1)).evaluate((el) =>
      getComputedStyle(el).getPropertyValue('-webkit-line-clamp'),
    );
    expect(clamp).toBe('2');
  });

  test('control: un título largo no pasa de dos líneas', async ({ page }) => {
    await abrir(page);
    const caja = await titulo(tarjetas(page).nth(1)).boundingBox();
    expect(caja?.height ?? 0).toBeGreaterThan(0);
    expect(caja?.height ?? 0).toBeLessThanOrEqual(46);
  });

  test('control: un título corto y uno largo reservan la misma altura', async ({ page }) => {
    await abrir(page);
    const largo = await titulo(tarjetas(page).nth(1)).boundingBox();
    const corto = await titulo(tarjetas(page).nth(2)).boundingBox();
    expect(largo?.height ?? 0).toBeGreaterThan(0);
    expect(Math.abs((largo?.height ?? 0) - (corto?.height ?? 1))).toBeLessThanOrEqual(1);
  });

  test('control: solo la tarjeta destacada lleva la insignia', async ({ page }) => {
    await abrir(page);
    await expect(insignia(tarjetas(page).nth(0))).toHaveCount(1);
    await expect(insignia(tarjetas(page).nth(1))).toHaveCount(0);
    await expect(insignia(tarjetas(page).nth(2))).toHaveCount(0);
  });
});
