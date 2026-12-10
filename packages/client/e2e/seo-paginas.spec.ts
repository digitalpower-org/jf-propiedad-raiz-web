/**
 * AC2.7.1 y AC2.7.2 en las páginas sin datos del backend (inicio, listados, contacto, consignación
 * y legales): título y descripción propios en cada idioma, canonical y hreflang. Antes heredaban
 * el título y la descripción genéricos de la raíz, sin canonical ni alternativas.
 *
 * También la 404 del sitio para rutas que no existen: con menú, en el idioma de la ruta.
 */

import { test, expect } from '@playwright/test';

const PAGINAS = [
  { es: '/es', en: '/en', titulo: { es: 'Inmuebles en venta', en: 'Properties for sale' } },
  {
    es: '/es/venta',
    en: '/en/sale',
    titulo: { es: 'Inmuebles en venta', en: 'Properties for Sale' },
  },
  {
    es: '/es/alquiler',
    en: '/en/rent',
    titulo: { es: 'Inmuebles en alquiler', en: 'Properties for Rent' },
  },
  {
    es: '/es/proyectos',
    en: '/en/projects',
    titulo: { es: 'Proyectos sobre planos', en: 'Off-Plan Projects' },
  },
  { es: '/es/contacto', en: '/en/contact', titulo: { es: 'Contacto', en: 'Contact' } },
  {
    es: '/es/consigne-su-propiedad',
    en: '/en/list-your-property',
    titulo: { es: 'Consigne su propiedad', en: 'List Your Property' },
  },
  { es: '/es/terminos', en: '/en/terms', titulo: { es: 'Términos', en: 'Terms' } },
  {
    es: '/es/aviso-de-privacidad',
    en: '/en/privacy-notice',
    titulo: { es: 'Aviso de Privacidad', en: 'Privacy Notice' },
  },
  {
    es: '/es/politica-de-tratamiento-de-datos',
    en: '/en/data-processing-policy',
    titulo: { es: 'Política de Tratamiento', en: 'Personal Data Processing Policy' },
  },
] as const;

const fin = (ruta: string) => new RegExp(`${ruta.replace(/\//g, '\\/')}$`);

for (const pagina of PAGINAS) {
  for (const locale of ['es', 'en'] as const) {
    const ruta = pagina[locale];

    test(`${ruta}: título, descripción, canonical y hreflang propios`, async ({ page }) => {
      await page.goto(ruta);

      // El inicio lleva la marca primero; las demás, la marca al final.
      await expect(page).toHaveTitle(
        ruta === '/es' || ruta === '/en'
          ? new RegExp(`^JF Propiedad Raíz \\| ${pagina.titulo[locale]}`)
          : new RegExp(`^${pagina.titulo[locale]}.* \\| JF Propiedad Raíz$`),
      );
      // Vista previa al compartir: imagen absoluta de 1200×630 y tarjeta grande de X.
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        /^https?:\/\/.+\/og-default\.jpg$/,
      );
      await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
        'content',
        '1200',
      );
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
        'content',
        'summary_large_image',
      );
      const descripcion = await page.locator('meta[name="description"]').getAttribute('content');
      expect(descripcion?.length).toBeGreaterThan(40);
      expect(descripcion?.length).toBeLessThanOrEqual(160);

      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', fin(ruta));
      await expect(page.locator('link[rel="alternate"][hreflang="es-CO"]')).toHaveAttribute(
        'href',
        fin(pagina.es),
      );
      await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
        'href',
        fin(pagina.en),
      );
      await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute(
        'href',
        fin(pagina.es),
      );
    });
  }
}

test('cada página tiene una descripción distinta', async ({ page }) => {
  const vistas = new Set<string | null>();
  for (const pagina of PAGINAS) {
    await page.goto(pagina.es);
    vistas.add(await page.locator('meta[name="description"]').getAttribute('content'));
  }
  expect(vistas.size).toBe(PAGINAS.length);
});

test.describe('404 del sitio', () => {
  test('en español: estado 404, con menú, texto en español y enlace al inicio', async ({
    page,
  }) => {
    const respuesta = await page.goto('/es/pagina-inexistente');

    expect(respuesta?.status()).toBe(404);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-CO');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página no encontrada');
    await expect(page.getByRole('navigation').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir al inicio' })).toHaveAttribute('href', '/es');
  });

  test('en inglés: texto en inglés y enlace a /en', async ({ page }) => {
    const respuesta = await page.goto('/en/some/missing/page');

    expect(respuesta?.status()).toBe(404);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
    await expect(page.getByRole('link', { name: 'Go to homepage' })).toHaveAttribute('href', '/en');
  });

  test('control: una ruta que existe no responde 404', async ({ page }) => {
    const respuesta = await page.goto('/es/contacto');
    expect(respuesta?.status()).toBe(200);
  });
});
