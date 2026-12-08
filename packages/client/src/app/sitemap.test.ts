/**
 * Tests de sitemap.xml principal (AC2.7.3, AC0.4.5).
 * Mockea solo el acceso al backend; usa el getRoute real.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRoute } from '@/i18n/routes';

vi.mock('server-only', () => ({ default: undefined }));

const fetchAllMock = vi.hoisted(() => vi.fn());
const fetchAboutMock = vi.hoisted(() => vi.fn());
vi.mock('@/server/public-properties', () => ({
  fetchAllPublicProperties: () => fetchAllMock(),
}));
vi.mock('@/server/about', () => ({
  fetchAboutServer: () => fetchAboutMock(),
}));
vi.mock('@/server/backend-url', () => ({
  backendUrl: (path: string) => `http://backend.test${path}`,
}));
vi.mock('@/server/config/server-config', () => ({
  env: { BFF_INTERNAL_KEY: 'test-internal-key-32-chars-minimum' },
}));

import Sitemap from './sitemap';

// Las lecturas públicas reenvían la IP del visitante (cabeceras-lectura.ts); fuera de una petición
// de Next no hay headers(), así que se simula sin IP.
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

const BASE = 'https://example.test';
const CREATED = '2026-11-01T10:00:00.000Z';
const aboutCompleto = {
  titulo: { es: 'Nosotros', en: 'About' },
  extracto: { es: 'Extracto' },
  secciones: [],
  equipo: [],
};

const card = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  slug: 'casa-JF-0001',
  destacada: false,
  createdAt: CREATED,
  titulo: { es: 'Casa', en: 'House' },
  ...over,
});

beforeAll(() => {
  process.env.NEXT_PUBLIC_SITE_URL = BASE;
});

beforeEach(() => {
  fetchAllMock.mockReset();
  fetchAllMock.mockResolvedValue([]);
  fetchAboutMock.mockResolvedValue(aboutCompleto);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ success: true, data: { items: [] } }))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const urlsOf = (result: { url: string }[], slug: string) =>
  result.filter((u) => u.url.includes(slug));

describe('sitemap principal', () => {
  it('incluye las rutas estáticas en ambos idiomas con hreflang', async () => {
    const result = await Sitemap();
    const home = result.find((u) => u.url === `${BASE}${getRoute('home', 'es')}`);

    expect(home).toBeDefined();
    expect(home?.alternates?.languages).toEqual({
      'es-CO': `${BASE}${getRoute('home', 'es')}`,
      en: `${BASE}${getRoute('home', 'en')}`,
      'x-default': `${BASE}${getRoute('home', 'es')}`,
    });
    expect(result.some((u) => u.url === `${BASE}${getRoute('home', 'en')}`)).toBe(true);
  });

  it('una propiedad con título en inglés genera entradas es y en', async () => {
    fetchAllMock.mockResolvedValue([card()]);
    const result = await Sitemap();
    const entradas = urlsOf(result, 'casa-JF-0001').map((u) => u.url);

    expect(entradas).toEqual([
      `${BASE}${getRoute('property', 'es', { slug: 'casa-JF-0001' })}`,
      `${BASE}${getRoute('property', 'en', { slug: 'casa-JF-0001' })}`,
    ]);
  });

  it('omite la entrada en inglés si falta titulo.en (AC0.4.5)', async () => {
    fetchAllMock.mockResolvedValue([
      card({ slug: 'sin-en-JF-0002', titulo: { es: 'Casa', en: '' } }),
      card({ slug: 'espacios-JF-0003', titulo: { es: 'Casa', en: '   ' } }),
    ]);
    const result = await Sitemap();

    expect(urlsOf(result, 'sin-en-JF-0002')).toHaveLength(1);
    expect(urlsOf(result, 'espacios-JF-0003')).toHaveLength(1);
    expect(urlsOf(result, 'sin-en-JF-0002')[0]?.url).toContain('/es/');
  });

  it('prioriza 0.9 las destacadas y 0.7 el resto', async () => {
    fetchAllMock.mockResolvedValue([
      card({ slug: 'dest-JF-0004', destacada: true }),
      card({ slug: 'norm-JF-0005', destacada: false }),
    ]);
    const result = await Sitemap();

    expect(urlsOf(result, 'dest-JF-0004')[0]?.priority).toBe(0.9);
    expect(urlsOf(result, 'norm-JF-0005')[0]?.priority).toBe(0.7);
  });

  it('usa createdAt como lastModified (la tarjeta no trae updatedAt)', async () => {
    fetchAllMock.mockResolvedValue([card()]);
    const result = await Sitemap();

    expect(urlsOf(result, 'casa-JF-0001')[0]?.lastModified).toEqual(new Date(CREATED));
  });

  it('si falla la lectura de propiedades sigue sirviendo lo demás y lo registra', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchAllMock.mockRejectedValue(new Error('backend caído'));
    const result = await Sitemap();

    expect(result.length).toBeGreaterThan(0);
    expect(result.some((u) => u.url.includes('JF-'))).toBe(false);
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('sitemap principal: hreflang de propiedades y servicios', () => {
  it('las propiedades declaran es-CO, en y x-default (apunta al español)', async () => {
    fetchAllMock.mockResolvedValue([card()]);
    const [es] = urlsOf(await Sitemap(), 'casa-JF-0001');
    const urlEs = `${BASE}${getRoute('property', 'es', { slug: 'casa-JF-0001' })}`;
    const urlEn = `${BASE}${getRoute('property', 'en', { slug: 'casa-JF-0001' })}`;

    expect(es?.alternates?.languages).toEqual({
      'es-CO': urlEs,
      en: urlEn,
      'x-default': urlEs,
    });
  });

  it('los servicios del backend generan entradas es y en con prioridad 0.8', async () => {
    stubServicios({ 'asesoria-legal': servicioCompleto });
    const entradas = urlsOf(await Sitemap(), 'asesoria-legal');

    expect(entradas.map((u) => u.url)).toEqual([
      `${BASE}${getRoute('serviceDetail', 'es', { slug: 'asesoria-legal' })}`,
      `${BASE}${getRoute('serviceDetail', 'en', { slug: 'asesoria-legal' })}`,
    ]);
    expect(entradas.every((u) => u.priority === 0.8)).toBe(true);
  });
});

// AC0.4.5: un servicio va al sitemap en inglés solo con titulo, resumen y cuerpo en inglés.
// El listado no trae `cuerpo`: hay que leer el detalle de cada servicio.
const servicioCompleto = {
  titulo: { es: 'Asesoría', en: 'Advice' },
  resumen: { es: 'Resumen', en: 'Summary' },
  cuerpo: { es: 'Cuerpo', en: 'Body' },
};

/** Listado con los slugs dados; el detalle de cada uno devuelve su objeto, o 500 si es null. */
function stubServicios(detalles: Record<string, Record<string, unknown> | null>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const ruta = new URL(url).pathname;
      if (ruta === '/api/v1/services') {
        const items = Object.keys(detalles).map((slug) => ({
          slug,
          titulo: { es: slug, en: slug },
          resumen: { es: 'r', en: 'r' },
        }));
        return new Response(JSON.stringify({ success: true, data: { items } }));
      }
      const slug = decodeURIComponent(ruta.replace('/api/v1/services/', ''));
      const detalle = detalles[slug];
      if (detalle === undefined) return new Response('{}', { status: 404 });
      if (detalle === null) return new Response('{}', { status: 500 });
      return new Response(JSON.stringify({ success: true, data: { slug, ...detalle } }));
    }),
  );
}

describe('sitemap | servicios en inglés (AC0.4.5, AC2.7.3)', () => {
  const urlEn = (slug: string) => `${BASE}${getRoute('serviceDetail', 'en', { slug })}`;
  const urlEs = (slug: string) => `${BASE}${getRoute('serviceDetail', 'es', { slug })}`;

  it('sin cuerpo en inglés lista solo el español', async () => {
    stubServicios({
      suelos: { ...servicioCompleto, cuerpo: { es: 'Cuerpo' } },
    });
    expect(urlsOf(await Sitemap(), 'suelos').map((u) => u.url)).toEqual([urlEs('suelos')]);
  });

  it('sin resumen en inglés lista solo el español', async () => {
    stubServicios({ suelos: { ...servicioCompleto, resumen: { es: 'Resumen', en: '  ' } } });
    expect(urlsOf(await Sitemap(), 'suelos').map((u) => u.url)).toEqual([urlEs('suelos')]);
  });

  it('sin título en inglés lista solo el español', async () => {
    stubServicios({ suelos: { ...servicioCompleto, titulo: { es: 'Suelos' } } });
    expect(urlsOf(await Sitemap(), 'suelos').map((u) => u.url)).toEqual([urlEs('suelos')]);
  });

  it('con todo en inglés lista español e inglés, y el español no anuncia el inglés si falta', async () => {
    stubServicios({
      completo: servicioCompleto,
      parcial: { ...servicioCompleto, cuerpo: { es: 'C' } },
    });
    const sitemap = await Sitemap();
    expect(urlsOf(sitemap, 'completo').map((u) => u.url)).toEqual([
      urlEs('completo'),
      urlEn('completo'),
    ]);
    const [parcial] = urlsOf(sitemap, 'parcial');
    expect(parcial?.alternates?.languages).toEqual({
      'es-CO': urlEs('parcial'),
      'x-default': urlEs('parcial'),
    });
  });

  it('si no se puede leer el detalle, lista solo el español y lo registra', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubServicios({ roto: null, completo: servicioCompleto });
    const sitemap = await Sitemap();
    expect(urlsOf(sitemap, 'roto').map((u) => u.url)).toEqual([urlEs('roto')]);
    expect(urlsOf(sitemap, 'completo')).toHaveLength(2);
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('sitemap | Nosotros (AC2.7.3, AC0.4.5)', () => {
  const es = () => `${BASE}${getRoute('about', 'es')}`;
  const en = () => `${BASE}${getRoute('about', 'en')}`;
  const urls = async () => (await Sitemap()).map((u) => u.url);

  it('con documento y título en inglés lista Nosotros en español e inglés', async () => {
    expect(await urls()).toEqual(expect.arrayContaining([es(), en()]));
  });

  it('sin título en inglés lista solo el español', async () => {
    fetchAboutMock.mockResolvedValue({ ...aboutCompleto, titulo: { es: 'Nosotros' } });
    const lista = await urls();

    expect(lista).toContain(es());
    expect(lista).not.toContain(en());
  });

  it('un título en inglés en blanco cuenta como sin traducir: lista solo el español', async () => {
    fetchAboutMock.mockResolvedValue({ ...aboutCompleto, titulo: { es: 'Nosotros', en: '   ' } });
    const lista = await urls();

    expect(lista).toContain(es());
    expect(lista).not.toContain(en());
  });

  it('sin documento no lista Nosotros en ningún idioma', async () => {
    fetchAboutMock.mockResolvedValue(null);
    const lista = await urls();

    expect(lista).not.toContain(es());
    expect(lista).not.toContain(en());
  });

  it('si no se puede leer, no lista Nosotros y el resto del sitemap sigue', async () => {
    fetchAboutMock.mockRejectedValue(new Error('backend caído'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const lista = await urls();

    expect(lista).not.toContain(es());
    expect(lista).not.toContain(en());
    expect(lista).toContain(`${BASE}${getRoute('home', 'es')}`);
  });
});
