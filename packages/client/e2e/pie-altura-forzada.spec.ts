import { test, expect } from '@playwright/test';

// Reportado en Edge de escritorio: el pie salía a media página, detrás de las tarjetas. Ocurre cuando
// algo ajeno al sitio (p. ej. una extensión) fija la altura de `body`: la página se encogía a una
// pantalla y su contenido se salía por debajo del pie.

for (const ruta of ['/es', '/es/terminos']) {
  test(`el pie va después de todo el contenido aunque body tenga altura fija: ${ruta}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 500 });
    await page.goto(ruta, { waitUntil: 'load' });
    await page.addStyleTag({ content: 'html, body { height: 100% }' });

    const { sobrante, pagina } = await page.evaluate(() => {
      const pie = document.querySelector('body > footer');
      const contenido = pie?.previousElementSibling;
      if (!pie || !contenido) throw new Error('No se encontró el pie o la página');
      return {
        // Contenido que se sale de la caja de la página y queda debajo o detrás del pie.
        sobrante: contenido.scrollHeight - contenido.clientHeight,
        pagina: contenido.getBoundingClientRect().bottom - pie.getBoundingClientRect().top,
      };
    });
    expect(sobrante).toBeLessThanOrEqual(1);
    expect(pagina).toBeLessThanOrEqual(1);
  });
}
