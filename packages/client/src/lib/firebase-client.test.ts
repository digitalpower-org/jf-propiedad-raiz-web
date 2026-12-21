import { describe, expect, it } from 'vitest';

import { urlEmuladorAuth } from './firebase-client';

describe('urlEmuladorAuth', () => {
  it('sin variable no usa el emulador', () => {
    expect(urlEmuladorAuth(undefined)).toBeNull();
    expect(urlEmuladorAuth('')).toBeNull();
    expect(urlEmuladorAuth('   ')).toBeNull();
  });

  it('convierte host:puerto local en la URL del emulador', () => {
    expect(urlEmuladorAuth('localhost:9099')).toBe('http://localhost:9099');
    expect(urlEmuladorAuth('127.0.0.1:9099')).toBe('http://127.0.0.1:9099');
    expect(urlEmuladorAuth('[::1]:9099')).toBe('http://[::1]:9099');
  });

  it('acepta el valor con esquema', () => {
    expect(urlEmuladorAuth('http://localhost:9099')).toBe('http://localhost:9099');
  });

  it('rechaza hosts que no son locales', () => {
    expect(urlEmuladorAuth('jfpropiedadraiz.com:9099')).toBeNull();
    expect(urlEmuladorAuth('192.168.1.10:9099')).toBeNull();
    expect(urlEmuladorAuth('localhost.evil.com:9099')).toBeNull();
  });
});
