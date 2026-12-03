import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

const { cookieValue, verifySession, redirect } = vi.hoisted(() => ({
  cookieValue: { value: undefined as string | undefined },
  verifySession: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === '__session' && cookieValue.value !== undefined
        ? { name, value: cookieValue.value }
        : undefined,
  }),
}));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/server/session/jwt', () => ({ verifySession }));
vi.mock('@/components/admin/AdminShell', () => ({ AdminShell: () => null }));

import ProtectedLayout from './layout';
import { metadata as adminMetadata } from '../layout';

const params = Promise.resolve({ locale: 'es' });

beforeEach(() => {
  cookieValue.value = undefined;
  verifySession.mockReset();
  redirect.mockClear();
});

describe('admin/(protected)/layout (AC1.5.x)', () => {
  it('sin cookie redirige al login', async () => {
    await expect(ProtectedLayout({ children: null, params })).rejects.toThrow(
      'REDIRECT:/es/admin/login',
    );
  });

  it('con cookie inválida redirige al login', async () => {
    cookieValue.value = 'basura';
    verifySession.mockReturnValue(null);
    await expect(ProtectedLayout({ children: null, params })).rejects.toThrow(
      'REDIRECT:/es/admin/login',
    );
    expect(verifySession).toHaveBeenCalledWith('basura');
  });

  it('con cookie válida pinta el shell con el correo de la sesión', async () => {
    cookieValue.value = 'jwt-valido';
    verifySession.mockReturnValue({ sub: 'uid-1', email: 'admin@jf.com', role: 'admin' });
    const el = (await ProtectedLayout({ children: 'hijo', params })) as ReactElement<{
      email: string;
      locale: string;
      children: unknown;
    }>;
    expect(redirect).not.toHaveBeenCalled();
    expect(el.props.email).toBe('admin@jf.com');
    expect(el.props.locale).toBe('es');
    expect(el.props.children).toBe('hijo');
    expect(JSON.stringify(el.props)).not.toContain('uid-1');
  });
});

describe('admin/layout (AC2.7.4)', () => {
  it('pide a los buscadores no indexar el panel', () => {
    expect(adminMetadata.robots).toEqual({ index: false, follow: false });
  });
});
