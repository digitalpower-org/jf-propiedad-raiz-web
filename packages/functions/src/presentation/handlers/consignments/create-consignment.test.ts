import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { setup } from '../../testing/appBuilderTestHarness';

const INTERNAL_KEY = 'k'.repeat(32);

const inputValido = {
  nombre: 'Juan Pérez',
  telefono: '+573001234567',
  email: 'cliente@ejemplo.com',
  tipo: 'CASA',
  departamento: 'Antioquia',
  municipio: 'Medellín',
  consent: true,
};

describe('POST /api/v1/consignments', () => {
  it('rechaza sin clave interna con 401', async () => {
    const { app } = setup();

    const response = await request(app).post('/api/v1/consignments').send(inputValido);

    expect(response.status).toBe(401);
    expect(response.body.data.code).toBe('UNAUTHORIZED');
  });

  it('rechaza con 422 cuando consent falta (CONSENT_REQUIRED)', async () => {
    const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
    const { app } = setup({ emailSender });
    const { consent: _consent, ...sinConsent } = inputValido;

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send(sinConsent);

    expect(response.status).toBe(422);
    expect(response.body.data.code).toBe('CONSENT_REQUIRED');
    expect(emailSender.send).not.toHaveBeenCalled();
  });

  it('rechaza con 422 cuando consent es false (CONSENT_REQUIRED)', async () => {
    const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
    const { app } = setup({ emailSender });

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send({ ...inputValido, consent: false });

    expect(response.status).toBe(422);
    expect(response.body.data.code).toBe('CONSENT_REQUIRED');
    expect(emailSender.send).not.toHaveBeenCalled();
  });

  it('rechaza con 422 cuando consent no es booleano (VALIDATION_ERROR)', async () => {
    const { app } = setup();

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send({ ...inputValido, consent: 'true' });

    expect(response.status).toBe(422);
    expect(response.body.data.code).toBe('VALIDATION_ERROR');
  });

  it('rechaza con 422 cuando falta consent y el email es inválido (VALIDATION_ERROR)', async () => {
    const { app } = setup();
    const { consent: _consent, ...sinConsent } = inputValido;

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send({ ...sinConsent, email: 'no-es-un-email' });

    expect(response.status).toBe(422);
    expect(response.body.data.code).toBe('VALIDATION_ERROR');
  });

  it('retorna 200 y enviado=true cuando la solicitud es válida', async () => {
    const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
    const { app } = setup({ emailSender });

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send(inputValido);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.enviado).toBe(true);
    expect(vi.mocked(emailSender.send)).toHaveBeenCalledTimes(2);

    const llamadas = vi.mocked(emailSender.send).mock.calls;
    expect(llamadas[0]?.[4]).toEqual({
      consignmentRequestId: expect.any(String),
      consignmentKind: 'admin',
    });
    expect(llamadas[1]?.[4]).toEqual({
      consignmentRequestId: expect.any(String),
      consignmentKind: 'client',
    });
    expect(llamadas[0]?.[4].consignmentRequestId).toBe(llamadas[1]?.[4].consignmentRequestId);
  });

  it('retorna 502 con EMAIL_DELIVERY_FAILED cuando falla el envío de correo', async () => {
    const emailSender = {
      send: vi.fn().mockRejectedValue(new Error('Resend error: Invalid API key')),
    };
    const { app } = setup({ emailSender });

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send(inputValido);

    expect(response.status).toBe(502);
    expect(response.body.data.code).toBe('EMAIL_DELIVERY_FAILED');
  });

  it('retorna 200 y enviado=true cuando solo falla el recibo al solicitante', async () => {
    const emailSender = {
      send: vi.fn().mockImplementation((to) => {
        if (to === 'cliente@ejemplo.com') throw new Error('Resend error: Invalid API key');
        return Promise.resolve();
      }),
    };
    const { app, logger } = setup({ emailSender });

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send(inputValido);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.enviado).toBe(true);
    expect(vi.mocked(emailSender.send)).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'consignment_email_recibo_failed',
      expect.objectContaining({ error: expect.any(String) }),
    );
  });

  it('retorna enviado=false y no envía correos cuando el honeypot `sitio` tiene valor', async () => {
    const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
    const { app } = setup({ emailSender });

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send({ ...inputValido, sitio: 'bot-value' });

    expect(response.status).toBe(200);
    expect(response.body.data.enviado).toBe(false);
    expect(emailSender.send).not.toHaveBeenCalled();
  });

  it('rechaza con 422 cuando el cuerpo tiene campos inválidos', async () => {
    const { app } = setup();

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send({ ...inputValido, email: 'no-es-un-email' });

    expect(response.status).toBe(422);
    expect(response.body.data.code).toBe('VALIDATION_ERROR');
  });

  it('rechaza con 405 para método GET', async () => {
    const { app } = setup();

    const response = await request(app)
      .get('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY);

    expect(response.status).toBe(405);
    expect(response.body.data.code).toBe('METHOD_NOT_ALLOWED');
  });

  describe('validación de frontera', () => {
    it('teléfono 3001234567 → 200 y el correo usa +573001234567', async () => {
      const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
      const { app } = setup({ emailSender });

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, telefono: '3001234567' });

      expect(response.status).toBe(200);
      const html = vi.mocked(emailSender.send).mock.calls[0]?.[2] as string;
      expect(html).toContain('wa.me/573001234567');
      expect(html).toContain('tel:+573001234567');
    });

    it('teléfono +573001234567 → 200 sin cambios', async () => {
      const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
      const { app } = setup({ emailSender });

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send(inputValido);

      expect(response.status).toBe(200);
      const html = vi.mocked(emailSender.send).mock.calls[0]?.[2] as string;
      expect(html).toContain('wa.me/573001234567');
      expect(html).toContain('tel:+573001234567');
    });

    it('teléfono 6041234567 → 422 VALIDATION_ERROR', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, telefono: '6041234567' });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('teléfono vacío → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, telefono: '' });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('teléfono 9 dígitos → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, telefono: '300123456' });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('teléfono 11 dígitos → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, telefono: '30012345678' });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('nombre 121 → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, nombre: 'a'.repeat(121) });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('nombre 120 → 200', async () => {
      const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
      const { app } = setup({ emailSender });

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, nombre: 'a'.repeat(120) });

      expect(response.status).toBe(200);
    });

    it('nombre solo espacios → 422 (trim)', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, nombre: '   ' });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('mensaje 2001 → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, mensaje: 'a'.repeat(2001) });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('mensaje 2000 → 200', async () => {
      const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
      const { app } = setup({ emailSender });

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, mensaje: 'a'.repeat(2000) });

      expect(response.status).toBe(200);
    });

    it('email 255 caracteres → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, email: 'a'.repeat(243) + '@ejemplo.com' });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('email malformado → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, email: 'no-es-un-email' });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('departamento 81 → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, departamento: 'a'.repeat(81) });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('municipio 121 → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, municipio: 'a'.repeat(121) });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('sitio 201 → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, sitio: 'a'.repeat(201) });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('sitio normal → 200 enviado=false', async () => {
      const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
      const { app } = setup({ emailSender });

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, sitio: 'bot-value' });

      expect(response.status).toBe(200);
      expect(response.body.data.enviado).toBe(false);
      expect(emailSender.send).not.toHaveBeenCalled();
    });

    it('valor 0 → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, valor: 0 });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('valor -1 → 422', async () => {
      const { app } = setup();

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, valor: -1 });

      expect(response.status).toBe(422);
      expect(response.body.data.code).toBe('VALIDATION_ERROR');
    });

    it('valor 1 → 200', async () => {
      const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
      const { app } = setup({ emailSender });

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send({ ...inputValido, valor: 1 });

      expect(response.status).toBe(200);
    });

    it('valor ausente → 200', async () => {
      const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
      const { app } = setup({ emailSender });
      const sinValor = { ...inputValido };

      const response = await request(app)
        .post('/api/v1/consignments')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-IP', '203.0.113.10')
        .send(sinValor);

      expect(response.status).toBe(200);
    });
  });
});
