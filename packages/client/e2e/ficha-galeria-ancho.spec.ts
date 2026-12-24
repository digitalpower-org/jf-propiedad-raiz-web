/**
 * Con 6 fotos o más, la tira de miniaturas ensanchaba su columna: en el celular la foto salía cortada
 * y en tableta y computador se cortaban el precio y los datos. La tira debe desplazarse por dentro.
 * El seed no trae fotos, así que se añade a la columna una tira equivalente a 25 miniaturas.
 */
import { expect, test } from './helpers/client-ip';

const FICHA = '/es/propiedad/apartamento-en-venta-en-quinta-JF-0001';

for (const ancho of [320, 375, 820, 1024, 1366]) {
  test(
    `AC2.4.1 | muchas miniaturas no ensanchan la ficha (${ancho} px)`,
    { tag: '@backend' },
    async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 800 });
      await page.goto(FICHA);
      const galeria = page.getByRole('region', { name: 'Galería' });
      await galeria.evaluate((nodo) => {
        const tira = document.createElement('div');
        tira.style.cssText = 'display:flex;overflow-x:auto';
        const contenido = document.createElement('div');
        contenido.style.cssText = 'flex:0 0 1950px;height:52px';
        tira.append(contenido);
        nodo.append(tira);
      });

      const caja = (await galeria.boundingBox())!;
      expect(caja.x + caja.width).toBeLessThanOrEqual(ancho);
      for (const dato of await page.locator('main [data-spec]').all()) {
        const fila = (await dato.boundingBox())!;
        expect(fila.x + fila.width).toBeLessThanOrEqual(ancho);
      }
    },
  );
}
