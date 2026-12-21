import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { App } from 'firebase-admin/app';

import type { ServerConfig } from '../config/server-config';
import { getAdminApp } from './admin-app';

const mocks = vi.hoisted(() => ({
  getApps: vi.fn(),
  initializeApp: vi.fn(),
  app: vi.fn(),
}));

vi.mock('firebase-admin/app', () => ({ getApps: mocks.getApps }));
vi.mock('firebase-admin', () => ({
  initializeApp: mocks.initializeApp,
  app: mocks.app,
}));

const config: Pick<ServerConfig, 'firebaseProjectId' | 'firebaseAuthEmulatorHost'> = {
  firebaseProjectId: 'project-1',
  firebaseAuthEmulatorHost: '127.0.0.1:9099',
};

describe('getAdminApp', () => {
  const originalEmulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const originalFunctionsEmulator = process.env.FUNCTIONS_EMULATOR;

  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.FUNCTIONS_EMULATOR;
  });

  afterEach(() => {
    restoreEnv('FIREBASE_AUTH_EMULATOR_HOST', originalEmulatorHost);
    restoreEnv('FUNCTIONS_EMULATOR', originalFunctionsEmulator);
  });

  it('inicializa la app cuando no existe ninguna', () => {
    const app = { name: 'app' } as unknown as App;
    mocks.getApps.mockReturnValue([]);
    mocks.app.mockReturnValue(app);

    const result = getAdminApp(config);

    expect(mocks.initializeApp).toHaveBeenCalledWith({ projectId: 'project-1' });
    expect(mocks.app).toHaveBeenCalledTimes(1);
    expect(result).toBe(app);
  });

  it('reutiliza la app existente sin reinicializar', () => {
    const app = { name: 'app' } as unknown as App;
    mocks.getApps.mockReturnValue([app]);
    mocks.app.mockReturnValue(app);

    const result = getAdminApp(config);

    expect(mocks.initializeApp).not.toHaveBeenCalled();
    expect(result).toBe(app);
  });

  it('elimina FIREBASE_AUTH_EMULATOR_HOST fuera del emulador de Functions', () => {
    process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
    mocks.getApps.mockReturnValue([]);
    mocks.app.mockReturnValue({} as App);

    getAdminApp(config);

    expect(process.env.FIREBASE_AUTH_EMULATOR_HOST).toBeUndefined();
  });

  it('conserva FIREBASE_AUTH_EMULATOR_HOST dentro del emulador de Functions', () => {
    process.env.FUNCTIONS_EMULATOR = 'true';
    process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
    mocks.getApps.mockReturnValue([]);
    mocks.app.mockReturnValue({} as App);

    getAdminApp(config);

    expect(process.env.FIREBASE_AUTH_EMULATOR_HOST).toBe('127.0.0.1:9099');
  });
});

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
