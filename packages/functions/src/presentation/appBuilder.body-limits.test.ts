import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { INTERNAL_KEY, setup } from './testing/appBuilderTestHarness';

describe('límites de cuerpo y Content-Type (appBuilder)', () => {
  const inputValido = {
    nombre: 'Juan Pérez',
    telefono: '+573001234567',
    email: 'cliente@ejemplo.com',
    tipo: 'CASA',
    departamento: 'Antioquia',
    municipio: 'Medellín',
    consent: true,
  };

  it('body JSON > 1 MB → 413 PAYLOAD_TOO_LARGE sin logger.error', async () => {
    const { app, logger } = setup();
    const cuerpoGrande = JSON.stringify({ datos: 'x'.repeat(2 * 1024 * 1024) });

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .set('Content-Type', 'application/json')
      .send(cuerpoGrande);

    expect(response.status).toBe(413);
    expect(response.body.data.code).toBe('PAYLOAD_TOO_LARGE');
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('Content-Type text/plain con body → 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const { app } = setup();

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .set('Content-Type', 'text/plain')
      .send('cuerpo en texto plano');

    expect(response.status).toBe(415);
    expect(response.body.data.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('Content-Type application/json; charset=latin1 → 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const { app } = setup();

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .set('Content-Type', 'application/json; charset=latin1')
      .send('{"nombre": "Juan"}');

    expect(response.status).toBe(415);
    expect(response.body.data.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('JSON malformado → 422 VALIDATION_ERROR', async () => {
    const { app } = setup();

    const response = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .set('Content-Type', 'application/json')
      .send('{');

    expect(response.status).toBe(422);
    expect(response.body.data.code).toBe('VALIDATION_ERROR');
  });

  it('GET /health con text/plain → 200 (el guard no aplica)', async () => {
    const { app } = setup();

    const response = await request(app).get('/health').set('Content-Type', 'text/plain');

    expect(response.status).toBe(200);
  });

  it('casos existentes de consignación siguen verdes', async () => {
    const emailSender = { send: vi.fn().mockResolvedValue(undefined) };
    const { app } = setup({ emailSender });

    const ok = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send(inputValido);
    expect(ok.status).toBe(200);

    const sinClave = await request(app).post('/api/v1/consignments').send(inputValido);
    expect(sinClave.status).toBe(401);
    expect(sinClave.body.data.code).toBe('UNAUTHORIZED');

    const emailInvalido = await request(app)
      .post('/api/v1/consignments')
      .set('X-Internal-Key', INTERNAL_KEY)
      .set('X-Client-IP', '203.0.113.10')
      .send({ ...inputValido, email: 'no-es-un-email' });
    expect(emailInvalido.status).toBe(422);
    expect(emailInvalido.body.data.code).toBe('VALIDATION_ERROR');
  });
});
