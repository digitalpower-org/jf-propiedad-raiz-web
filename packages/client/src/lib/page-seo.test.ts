import { describe, expect, it } from 'vitest';
import { getRoute } from '@/i18n/routes';
import { buildPageMetadata, type PageSeoInput } from './page-seo';
import { SITE_NAME, getBaseUrl } from './property-seo';

// AC2.7.1, AC2.7.2 y AC0.4.5 para las páginas estáticas: título del idioma de la página, descripción
// solo si existe, canonical y hreflang, y robots según `indexar`. Los textos son de ejemplo.

const construir = (locale: 'es' | 'en', extra: Partial<PageSeoInput> = {}) =>
  buildPageMetadata({
    routeKey: 'services',
    locale,
    title: locale === 'es' ? 'Servicios' : 'Services',
    indexar: true,
    ...extra,
  });

describe('buildPageMetadata | título y descripción', () => {
  it('el título lleva el nombre del sitio, en el idioma de la página', () => {
    expect(construir('es').title).toBe(`Servicios | ${SITE_NAME}`);
    expect(construir('en').title).toBe(`Services | ${SITE_NAME}`);
  });

  it('usa la descripción recibida y la corta a 160 caracteres', () => {
    expect(construir('es', { description: 'Texto de ejemplo' }).description).toBe(
      'Texto de ejemplo',
    );
    expect(construir('es', { description: 'x'.repeat(200) }).description).toHaveLength(160);
  });

  it('control: sin descripción no inventa una', () => {
    expect(construir('es').description).toBeUndefined();
    expect(construir('en').description).toBeUndefined();
  });
});

describe('buildPageMetadata | canonical y hreflang (AC2.7.1, AC2.7.2)', () => {
  it('en español: canonical en español y alternativas es-CO, en y x-default', () => {
    const base = getBaseUrl();
    const m = construir('es');

    expect(m.alternates?.canonical).toBe(`${base}/es/servicios`);
    expect(m.alternates?.languages).toEqual({
      'es-CO': `${base}/es/servicios`,
      en: `${base}/en/services`,
      'x-default': `${base}/es/servicios`,
    });
  });

  it('en inglés: canonical en inglés y las mismas alternativas', () => {
    const base = getBaseUrl();
    const m = construir('en');

    expect(m.alternates?.canonical).toBe(`${base}/en/services`);
    expect(m.alternates?.languages).toEqual({
      'es-CO': `${base}/es/servicios`,
      en: `${base}/en/services`,
      'x-default': `${base}/es/servicios`,
    });
  });

  it('sirve para cualquier ruta sin parámetros, no solo servicios', () => {
    const base = getBaseUrl();
    const m = construir('en', { routeKey: 'contact' });

    expect(m.alternates?.canonical).toBe(`${base}${getRoute('contact', 'en')}`);
    expect(m.alternates?.languages).toEqual({
      'es-CO': `${base}${getRoute('contact', 'es')}`,
      en: `${base}${getRoute('contact', 'en')}`,
      'x-default': `${base}${getRoute('contact', 'es')}`,
    });
  });
});

describe('buildPageMetadata | indexación y Open Graph', () => {
  it('indexar=true: index y follow', () => {
    expect(construir('es').robots).toEqual({ index: true, follow: true });
  });

  it('indexar=false: noindex, pero se siguen los enlaces', () => {
    expect(construir('es', { indexar: false }).robots).toEqual({ index: false, follow: true });
    expect(construir('en', { indexar: false }).robots).toEqual({ index: false, follow: true });
  });

  it('Open Graph: título sin el sitio, url canonical, tipo, idioma y nombre del sitio', () => {
    const base = getBaseUrl();

    expect(construir('es').openGraph).toMatchObject({
      title: 'Servicios',
      url: `${base}/es/servicios`,
      type: 'website',
      locale: 'es-CO',
      siteName: SITE_NAME,
    });
    expect(construir('en').openGraph).toMatchObject({
      title: 'Services',
      url: `${base}/en/services`,
      locale: 'en_US',
    });
  });
});

describe('buildPageMetadata | rutas con parámetros (detalle de servicio)', () => {
  it('canonical y hreflang del detalle usan el slug', () => {
    const base = getBaseUrl();
    const m = construir('en', { routeKey: 'serviceDetail', params: { slug: 'asesoria-legal' } });
    const es = `${base}${getRoute('serviceDetail', 'es', { slug: 'asesoria-legal' })}`;
    const en = `${base}${getRoute('serviceDetail', 'en', { slug: 'asesoria-legal' })}`;
    expect(m.alternates?.canonical).toBe(en);
    expect(m.alternates?.languages).toEqual({ 'es-CO': es, en, 'x-default': es });
  });
});
