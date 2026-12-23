/**
 * AC4.1.13 / AC0.4.7 — E2E del editor de inmuebles con backend real (gate 8): vaciar un dato opcional
 * lo borra de verdad, y el enlace conserva las letras con tilde y la ñ.
 *
 * Crea su propio inmueble, oculto, para no tocar los del seed que ven las demás pruebas.
 */
import { expect, test } from '@playwright/test';
import { iniciarSesion } from './helpers/sesion-admin';

test.describe.configure({ retries: 0 });

test(
  'AC4.1.13 | los datos opcionales que se vacían no vuelven al recargar',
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
          titulo: { es: 'Cabaña con jardín en El Peñol', en: 'Cabin', autoTranslate: false },
          departamento: 'Antioquia',
          municipio: 'Rionegro',
          precio: 450000000,
          administracion: 250000,
          antiguedad: '2018',
          condicion: 'OBRA_GRIS',
          deposito: 2,
          banos: 3,
        }),
      });
      return (await respuesta.json()).data as { id: string; slug: string };
    });
    expect(creado.slug).toMatch(/^cabana-con-jardin-en-el-penol-JF-\d{4}$/);

    await page.goto(`/es/admin/propiedades/${creado.id}`);
    const administracion = page.getByLabel(/^Administración/);
    const cuartos = page.getByLabel('Cuartos útiles');
    const antiguedad = page.getByLabel(/^Antigüedad/);
    const condicion = page.getByRole('combobox', { name: 'Condición' });
    await expect(administracion).toHaveValue('250.000');
    await expect(condicion).toHaveValue('Obra gris');

    await administracion.fill('');
    await cuartos.fill('');
    await antiguedad.fill('');
    await condicion.click();
    await page.getByRole('option', { name: 'Obra gris' }).click(); // elegirla de nuevo la quita
    await expect(condicion).toHaveValue('');
    await page.getByRole('button', { name: 'Guardar sin activar' }).click();
    await expect(page.getByText('Cambios guardados. Sigue oculto.')).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Baños')).toHaveValue('3'); // lo que no se tocó sigue igual
    for (const campo of [administracion, cuartos, antiguedad, condicion]) {
      await expect(campo).toHaveValue('');
    }
  },
);
