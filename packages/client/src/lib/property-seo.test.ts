/**
 * Tests del SEO de la ficha (AC2.7.1, 2.7.2, 2.7.3, 2.7.6).
 */

import { describe, expect, it, vi } from 'vitest';
import type { PropertyDetail } from '@jf/shared-types';
import { getRoute } from '@/i18n/routes';
import { buildPropertyJsonLd, buildPropertyMetadata, serializeJsonLd } from './property-seo';

const BASE = 'https://example.test';
const SLUG = 'casa-en-el-retiro-JF-0010';

function makeProperty(overrides: Record<string, unknown> = {}): PropertyDetail {
  return {
    slug: SLUG,
    status: 'ACTIVE',
    titulo: { es: 'Casa en El Retiro', en: 'House in El Retiro' },
    descripcion: { es: 'Descripción en español', en: 'Description in English' },
    precio: 450000000,
    municipio: 'El Retiro',
    departamento: 'Antioquia',
    areaConstruida: 120,
    dormitorios: 3,
    banos: 2,
    fotos: [
      {
        derivados: [{ clave: 'f/320.webp' }, { clave: 'f/640.webp' }, { clave: 'f/1280.webp' }],
      },
    ],
    ...overrides,
  } as unknown as PropertyDetail;
}

const input = (locale: 'es' | 'en', property = makeProperty()) => ({
  property,
  locale,
  slug: SLUG,
  baseUrl: BASE,
});

describe('buildPropertyMetadata (AC2.7.1 / 2.7.2)', () => {
  it('arma el título con el nombre del inmueble en cada idioma', () => {
    expect(buildPropertyMetadata(input('es')).title).toBe('Casa en El Retiro | JF Propiedad Raíz');
    expect(buildPropertyMetadata(input('en')).title).toBe('House in El Retiro | JF Propiedad Raíz');
  });

  it('recorta la descripción a 160 caracteres', () => {
    const largo = makeProperty({ descripcion: { es: 'x'.repeat(300), en: 'y'.repeat(300) } });
    expect(buildPropertyMetadata(input('es', largo)).description).toHaveLength(160);
  });

  it('el canonical apunta a la ruta del idioma actual', () => {
    const es = buildPropertyMetadata(input('es')).alternates?.canonical;
    const en = buildPropertyMetadata(input('en')).alternates?.canonical;
    expect(es).toBe(`${BASE}${getRoute('property', 'es', { slug: SLUG })}`);
    expect(en).toBe(`${BASE}${getRoute('property', 'en', { slug: SLUG })}`);
    expect(es).not.toBe(en);
  });

  it('declara hreflang es-CO, en y x-default (apunta al español)', () => {
    const languages = buildPropertyMetadata(input('en')).alternates?.languages as Record<
      string,
      string
    >;
    expect(Object.keys(languages).sort()).toEqual(['en', 'es-CO', 'x-default']);
    expect(languages['x-default']).toBe(languages['es-CO']);
    expect(languages.en).not.toBe(languages['es-CO']);
  });

  it('usa la derivada más grande como og:image y og-default.jpg si no hay fotos', () => {
    const conFoto = buildPropertyMetadata(input('es')).openGraph?.images as { url: string }[];
    expect(conFoto[0]?.url).toBe(`${BASE}/derivados/foto/f/1280.webp`);
    const sinFoto = buildPropertyMetadata(input('es', makeProperty({ fotos: [] }))).openGraph
      ?.images as { url: string }[];
    expect(sinFoto[0]?.url).toBe(`${BASE}/og-default.jpg`);
  });

  it('indexa en español aunque falte la traducción al inglés', () => {
    const sinEn = makeProperty({ titulo: { es: 'Casa', en: '' } });
    expect(buildPropertyMetadata(input('es', sinEn)).robots).toMatchObject({ index: true });
  });

  it('no indexa en inglés si falta la traducción completa', () => {
    const sinEn = makeProperty({ titulo: { es: 'Casa', en: '' } });
    expect(buildPropertyMetadata(input('en', sinEn)).robots).toMatchObject({ index: false });
  });
});

describe('buildPropertyJsonLd / serializeJsonLd (AC2.7.6)', () => {
  it('no contiene undefined y se puede parsear', () => {
    const sinArea = makeProperty({ areaConstruida: undefined, dormitorios: undefined });
    const texto = serializeJsonLd(buildPropertyJsonLd(input('es', sinArea)));
    expect(texto).not.toContain('undefined');
    expect(() => JSON.parse(texto)).not.toThrow();
    expect(JSON.parse(texto)).not.toHaveProperty('floorSize');
  });

  it('incluye inLanguage según el idioma y addressCountry "CO"', () => {
    const es = buildPropertyJsonLd(input('es'));
    const en = buildPropertyJsonLd(input('en'));
    expect(es.inLanguage).toBe('es-CO');
    expect(en.inLanguage).toBe('en');
    expect((es.address as { addressCountry: string }).addressCountry).toBe('CO');
  });

  it('escapa "<" para que una descripción no cierre el script', () => {
    const peligrosa = makeProperty({
      descripcion: { es: '</script><b>hola</b>', en: 'x' },
    });
    const texto = serializeJsonLd(buildPropertyJsonLd(input('es', peligrosa)));
    expect(texto).not.toContain('</script>');
    expect(JSON.parse(texto).description).toBe('</script><b>hola</b>');
  });
});

describe('og:image con el dominio público de medios', () => {
  it('usa NEXT_PUBLIC_MEDIA_BASE_URL cuando está configurada', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://media.test');
    const imagenes = buildPropertyMetadata(input('es')).openGraph?.images as { url: string }[];
    expect(imagenes[0]?.url).toBe('https://media.test/derivados/foto/f/1280.webp');
    vi.unstubAllEnvs();
  });
});

describe('inmueble sin descripción (la descripción es opcional en el contrato)', () => {
  const sinDescripcion = () => {
    const p = makeProperty() as unknown as Record<string, unknown>;
    delete p.descripcion;
    return p as unknown as PropertyDetail;
  };

  it('arma los metadatos sin fallar, en ambos idiomas', () => {
    for (const locale of ['es', 'en'] as const) {
      const meta = buildPropertyMetadata(input(locale, sinDescripcion()));
      expect(meta.description).toBe('');
    }
  });

  it('la versión en inglés se indexa si el título está traducido', () => {
    expect(buildPropertyMetadata(input('en', sinDescripcion())).robots).toEqual(
      buildPropertyMetadata(input('en')).robots,
    );
  });

  it('arma el JSON-LD sin fallar', () => {
    expect(() => buildPropertyJsonLd(input('es', sinDescripcion()))).not.toThrow();
  });
});

describe('título en inglés vacío (AC0.4.5)', () => {
  it('metadatos y JSON-LD usan el título en español', () => {
    const property = makeProperty({ titulo: { es: 'Casa en El Retiro', en: '' } });
    expect(buildPropertyMetadata(input('en', property)).title).toBe(
      'Casa en El Retiro | JF Propiedad Raíz',
    );
    expect(buildPropertyJsonLd(input('en', property)).name).toBe('Casa en El Retiro');
  });
});
