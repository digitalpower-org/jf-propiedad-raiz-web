import { expect, test, type Page } from '@playwright/test';

// Gate 7 (sin backend): nota de monitoreo de US3.2. Tras enviar, el formulario consulta cada 5 s
// las notificaciones del correo a Juan y, ante un fallo o 60 s sin entrega, avisa del retraso y
// ofrece WhatsApp. El envío y las notificaciones se simulan; el reloj se adelanta con page.clock.

const ES = '/es/consigne-su-propiedad';
const AVISO = 'Estamos experimentando retrasos con el correo';

async function abrir(page: Page, eventos: () => string[]) {
  const consultas: string[] = [];
  await page.clock.install();
  await page.route('**/api/consignments', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { enviado: true, requestId: 'req-e2e' } }),
    }),
  );
  await page.route('**/api/consignments/email-notifications**', (route) => {
    consultas.push(new URL(route.request().url()).searchParams.get('requestId') ?? '');
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          requestId: 'req-e2e',
          notifications: eventos().map((eventType, i) => ({
            eventId: `ev-${i}`,
            eventType,
            createdAt: '2026-12-06T00:00:00.000Z',
            receivedAt: '2026-12-06T00:00:01.000Z',
          })),
        },
      }),
    });
  });
  await page.goto(ES, { waitUntil: 'networkidle' });
  await page.getByLabel('Nombre completo').fill('Prueba Local');
  await page.getByLabel('Teléfono').fill('300 123 4567');
  await page.getByLabel('Correo electrónico').fill('prueba@example.com');
  await page.getByLabel('Tipo de inmueble').selectOption('CASA');
  await page.getByLabel('Departamento').selectOption('Antioquia');
  await page.getByLabel('Municipio').selectOption('Medellín');
  await page.getByLabel('Autorizo el Tratamiento de Datos Personales').check();
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();
  await expect(page.getByText('¡Solicitud recibida!')).toBeVisible();
  return consultas;
}

test.describe('US3.2 | aviso de retraso del correo de consignación', () => {
  test('un rebote confirmado avisa a los 5 s y ofrece WhatsApp con los datos', async ({ page }) => {
    const consultas = await abrir(page, () => ['email.sent', 'email.bounced']);
    await page.clock.runFor(5_000);
    await expect(page.getByText(AVISO)).toBeVisible();
    await expect(page.getByText('¡Solicitud recibida!')).toBeVisible();
    const enlace = page.getByRole('link', { name: 'Enviar por WhatsApp' });
    const texto = decodeURIComponent((await enlace.getAttribute('href'))?.split('?text=')[1] ?? '');
    expect(texto).toContain('Nombre: Prueba Local');
    expect(consultas).toEqual(['req-e2e']);
  });

  test('con el correo entregado no hay aviso y deja de consultar', async ({ page }) => {
    const consultas = await abrir(page, () => ['email.sent', 'email.delivered']);
    await page.clock.runFor(5_000);
    await expect.poll(() => consultas.length).toBe(1);
    await page.clock.runFor(60_000);
    await expect(page.getByText(AVISO)).toHaveCount(0);
    expect(consultas).toHaveLength(1);
  });

  test('sin entrega a los 60 s avisa del retraso, tras 12 consultas', async ({ page }) => {
    const consultas = await abrir(page, () => ['email.sent']);
    // De 5 en 5 s, esperando cada consulta, como pasa en tiempo real.
    for (let n = 1; n <= 11; n++) {
      await page.clock.runFor(5_000);
      await expect.poll(() => consultas.length).toBe(n);
    }
    await expect(page.getByText(AVISO)).toHaveCount(0);
    await page.clock.runFor(5_000);
    await expect(page.getByText(AVISO)).toBeVisible();
    expect(consultas).toHaveLength(12);
  });
});
