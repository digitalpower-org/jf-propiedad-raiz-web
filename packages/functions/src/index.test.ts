import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Punto de entrada de Functions (docs/DEPLOY.md §2): región, secretos declarados y app armada en
// la primera petición, para que el análisis del despliegue no valide la configuración.

const construirApp = vi.fn();
vi.mock('./construir-app.js', () => ({ construirApp }));

interface Endpoint {
  region: string[];
  availableMemoryMb: number;
  secretEnvironmentVariables?: { key: string }[];
}

type Api = ((req: unknown, res: unknown) => Promise<void>) & { __endpoint: Endpoint };

async function cargar(emulador: boolean): Promise<Api> {
  vi.resetModules();
  if (emulador) process.env.FUNCTIONS_EMULATOR = 'true';
  else delete process.env.FUNCTIONS_EMULATOR;
  const { api } = await import('./index.js');
  return api as unknown as Api;
}

const respuesta = () => {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
};

describe('index (Functions)', () => {
  const emuladorAntes = process.env.FUNCTIONS_EMULATOR;

  beforeEach(() => {
    construirApp.mockReset();
  });

  afterEach(() => {
    if (emuladorAntes === undefined) delete process.env.FUNCTIONS_EMULATOR;
    else process.env.FUNCTIONS_EMULATOR = emuladorAntes;
  });

  it('corre en us-east4, la región de Firestore, con memoria para procesar imágenes', async () => {
    const api = await cargar(false);
    expect(api.__endpoint.region).toEqual(['us-east4']);
    expect(api.__endpoint.availableMemoryMb).toBe(1024);
  });

  it('en producción declara los secretos de Secret Manager', async () => {
    const api = await cargar(false);
    expect(api.__endpoint.secretEnvironmentVariables?.map((s) => s.key)).toEqual([
      'BFF_INTERNAL_KEY',
      'RESEND_API_KEY',
      'RESEND_WEBHOOK_SECRET',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
    ]);
  });

  it('en el emulador no declara secretos (no se leen los de producción)', async () => {
    const api = await cargar(true);
    expect(api.__endpoint.secretEnvironmentVariables ?? []).toEqual([]);
  });

  it('cargar el módulo no arma la app: se arma en la primera petición y una sola vez', async () => {
    const app = vi.fn();
    construirApp.mockReturnValue(app);
    const api = await cargar(false);
    expect(construirApp).not.toHaveBeenCalled();

    await api({}, respuesta());
    await api({}, respuesta());
    expect(construirApp).toHaveBeenCalledTimes(1);
    expect(app).toHaveBeenCalledTimes(2);
  });

  it('si la configuración falla responde 500 y la siguiente petición lo reintenta', async () => {
    const errorConsola = vi.spyOn(console, 'error').mockImplementation(() => {});
    construirApp.mockImplementationOnce(() => {
      throw new Error('Falta BFF_INTERNAL_KEY');
    });
    const api = await cargar(false);

    const res = respuesta();
    await api({}, res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ success: false, data: { code: 'INTERNAL' } });

    const app = vi.fn();
    construirApp.mockReturnValue(app);
    await api({}, respuesta());
    expect(app).toHaveBeenCalledTimes(1);
    errorConsola.mockRestore();
  });
});
