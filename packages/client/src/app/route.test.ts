import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

import { GET } from './route';

// `/` → idioma del navegador (AC0.4.2). La redirección debe ser relativa: en App Hosting la URL
// de la petición trae la dirección interna del contenedor (https://0.0.0.0:8080).
describe('GET /', () => {
  const pedir = (acceptLanguage: string, url = 'https://0.0.0.0:8080/') =>
    GET(new NextRequest(url, { headers: { 'accept-language': acceptLanguage } }));

  it('redirige con 307 a /es por defecto, sin el host interno', () => {
    const res = pedir('es-CO,es;q=0.9');
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('/es');
  });

  it('redirige a /en si el navegador prefiere inglés', () => {
    expect(pedir('en-US,en;q=0.9').headers.get('location')).toBe('/en');
  });

  it('conserva la consulta', () => {
    expect(pedir('es', 'https://0.0.0.0:8080/?utm_source=whatsapp').headers.get('location')).toBe(
      '/es?utm_source=whatsapp',
    );
  });
});
