import type { Page } from '@playwright/test';

/**
 * Controles de los filtros del catálogo (Mantine, 2026-12-09). Tipo y ubicación son combobox: se
 * abren y se elige la opción por su texto. Los campos numéricos y las amenidades viven en «Más
 * filtros», que se despliega si hace falta.
 */

/** Elige el tipo de inmueble por su texto visible («Casa»). */
export async function elegirTipo(page: Page, opcion: string): Promise<void> {
  await page.locator('#filtro-tipo').click();
  await page.getByRole('option', { name: opcion, exact: true }).click();
}

/** Elige departamento y municipio en el selector en cascada. */
export async function elegirUbicacion(
  page: Page,
  departamento: string,
  municipio: string,
): Promise<void> {
  await page.locator('#filtro-ubicacion').click();
  await page.getByRole('option', { name: departamento, exact: true }).click();
  await page.getByRole('option', { name: municipio, exact: true }).click();
}

/** Despliega «Más filtros» si está cerrado. */
export async function abrirMasFiltros(page: Page): Promise<void> {
  const boton = page.getByRole('button', { name: /Más filtros|More filters/ });
  if ((await boton.count()) > 0) await boton.click();
}

/** Escribe en un campo de «Más filtros» por su placeholder, desplegando el bloque si hace falta. */
export async function llenar(page: Page, placeholder: string, valor: string): Promise<void> {
  const campo = page.getByPlaceholder(placeholder, { exact: true });
  if (!(await campo.isVisible())) await abrirMasFiltros(page);
  await campo.fill(valor);
}

/** Elige amenidades en el selector múltiple de «Más filtros». */
export async function elegirAmenidades(page: Page, nombres: readonly string[]): Promise<void> {
  const campo = page.locator('#filtro-amenidades');
  if (!(await campo.isVisible())) await abrirMasFiltros(page);
  await campo.click();
  for (const nombre of nombres) {
    await page.getByRole('option', { name: nombre, exact: true }).click();
  }
  await page.keyboard.press('Escape');
}
