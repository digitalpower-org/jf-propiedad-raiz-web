import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { AdminLogin } from '@/components/admin/AdminLogin';

const { signInWithPopup, renewSession, signOut, replace, refresh } = vi.hoisted(() => ({
  signInWithPopup: vi.fn(),
  renewSession: vi.fn(),
  signOut: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  signInWithPopup,
  GoogleAuthProvider: class {},
}));
vi.mock('@/lib/firebase-client', () => ({
  getFirebaseAuth: () => ({}),
  signOut,
}));
vi.mock('@/lib/auth-session', () => ({ renewSession }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ locale: 'es' }),
}));

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

beforeEach(() => {
  signInWithPopup.mockReset();
  renewSession.mockReset();
  signOut.mockReset().mockResolvedValue(undefined);
  replace.mockReset();
  refresh.mockReset();
});
afterEach(cleanup);

function renderLogin() {
  return render(
    <MantineProvider>
      <AdminLogin />
    </MantineProvider>,
  );
}

const botonGoogle = () => screen.getByRole('button', { name: /Continuar con Google/ });

describe('AdminLogin (AC1.1.8: solo Google)', () => {
  it('ofrece entrar con Google', () => {
    renderLogin();
    expect(botonGoogle()).toBeEnabled();
  });

  it('no tiene correo, contraseña ni «¿Olvidó su contraseña?»', () => {
    const { container } = renderLogin();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(container.querySelector('input[type="password"]')).toBeNull();
    expect(screen.queryByText(/Olvidó su contraseña/)).toBeNull();
  });

  it('tras Google crea la sesión y entra al panel', async () => {
    signInWithPopup.mockResolvedValue({ user: {} });
    renewSession.mockResolvedValue('token');
    renderLogin();
    fireEvent.click(botonGoogle());
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/es/admin'));
    expect(renewSession).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('si la cuenta no está autorizada, avisa en español y cierra la sesión de Firebase', async () => {
    signInWithPopup.mockResolvedValue({ user: {} });
    renewSession.mockRejectedValue(new Error('Renew failed'));
    renderLogin();
    fireEvent.click(botonGoogle());
    expect(await screen.findByRole('alert')).toHaveTextContent(/no tiene acceso/);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
    expect(botonGoogle()).toBeEnabled();
  });

  it('si el usuario cierra la ventana de Google, no muestra error', async () => {
    signInWithPopup.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    renderLogin();
    fireEvent.click(botonGoogle());
    await waitFor(() => expect(botonGoogle()).toBeEnabled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(renewSession).not.toHaveBeenCalled();
  });

  it('si falla la red, avisa en español', async () => {
    signInWithPopup.mockRejectedValue({ code: 'auth/network-request-failed' });
    renderLogin();
    fireEvent.click(botonGoogle());
    expect(await screen.findByRole('alert')).toHaveTextContent(/conexión/);
  });
});
