import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { INTERNAL_KEY, makePorts, setup, verifiedIdentity } from './testing/appBuilderTestHarness';
import { ApiError } from '../domain/errors/api-error';
import { errorCode } from '../domain/errors/errorCatalog';
import type { AliadosDto, TextoLegalDto } from '../application/ports/paginas-repository';

const LEGAL = '/api/v1/legal/terminos';
const ALIADOS = '/api/v1/partners';
const V1 = '2026-12-01T00:00:00.000Z';
const V2 = '2026-12-02T00:00:00.000Z';

const interno = { 'X-Internal-Key': INTERNAL_KEY };
const admin = {
  ...interno,
  'X-User-Id': verifiedIdentity.uid,
  'X-User-Role': 'admin',
  'X-User-Email': verifiedIdentity.email,
};

const GUARDADO: TextoLegalDto = {
  introduccion: { es: 'Intro', en: 'Intro EN' },
  secciones: [
    { id: 'uso', titulo: { es: '1. Uso', en: '1. Use' }, cuerpo: { es: 'Uno', en: 'One' } },
    { id: 'ley', titulo: { es: '2. Ley', en: '2. Law' }, cuerpo: { es: 'Dos', en: 'Two' } },
  ],
  borrador: true,
  updatedAt: V1,
};

const logo = (clave: string) => ({ derivados: [{ clave, ancho: 320, alto: 100 }] });

function montar({
  legal = null,
  aliados = null,
}: { legal?: TextoLegalDto | null; aliados?: AliadosDto | null } = {}) {
  return setup({
    rateLimiter: { check: vi.fn().mockResolvedValue({ allowed: true }) },
    revalidationGateway: { revalidate: vi.fn().mockResolvedValue({ ok: true }) },
    authorizedUsers: {
      findActiveByEmail: vi.fn().mockResolvedValue({ email: 'admin@example.com', role: 'admin' }),
    },
    translator: {
      translate: vi.fn(async (textos) => ({
        outputs: textos.map((t: { fieldPath: string; text: string }) => ({
          fieldPath: t.fieldPath,
          translated: `${t.text} (EN)`,
        })),
        hasErrors: false,
      })),
    },
    legales: {
      obtener: vi.fn().mockResolvedValue(legal),
      guardar: vi.fn(async (_doc, contenido) => ({ ...contenido, updatedAt: V2 })),
    },
    aliados: {
      obtener: vi.fn().mockResolvedValue(aliados),
      guardar: vi.fn(async (contenido) => ({ ...contenido, updatedAt: V2 })),
    },
    mediaStorage: {
      ...makePorts().mediaStorage,
      deleteDerivados: vi.fn().mockResolvedValue(undefined),
    },
  });
}

describe('Textos legales (US4.6)', () => {
  const cuerpo = {
    introduccion: { es: 'Intro', en: 'Intro EN' },
    secciones: [
      { id: 'ley', titulo: { es: '2. Ley' }, cuerpo: { es: 'Dos' } },
      { id: 'uso', titulo: { es: '' }, cuerpo: { es: 'Uno cambiado' } },
    ],
    borrador: false,
    updatedAt: V1,
  };

  it('responde 404 si nadie lo ha editado y 422 si el documento no existe', async () => {
    const { app } = montar();
    expect((await request(app).get(LEGAL).set(interno)).status).toBe(404);
    expect((await request(app).get('/api/v1/legal/otro').set(interno)).status).toBe(422);
  });

  it('sirve el texto guardado sin sesión', async () => {
    const { app } = montar({ legal: GUARDADO });
    const res = await request(app).get(LEGAL).set(interno);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(GUARDADO);
  });

  it('no deja guardar sin sesión', async () => {
    const { app, legales } = montar({ legal: GUARDADO });
    expect((await request(app).put(LEGAL).set(interno).send(cuerpo)).status).toBe(401);
    expect(legales.guardar).not.toHaveBeenCalled();
  });

  it('al reordenar solo traduce lo que cambió, y revalida las páginas', async () => {
    const { app, translator, revalidationGateway, legales } = montar({ legal: GUARDADO });
    const res = await request(app).put(LEGAL).set(admin).send(cuerpo);
    expect(res.status).toBe(200);
    expect(translator.translate).toHaveBeenCalledWith([
      { fieldPath: 'secciones[1].cuerpo', text: 'Uno cambiado' },
    ]);
    expect(res.body.data.secciones[0].cuerpo.en).toBe('Two');
    expect(res.body.data.secciones[1]).toMatchObject({
      titulo: { es: '' },
      cuerpo: { es: 'Uno cambiado', en: 'Uno cambiado (EN)', enPendiente: false },
    });
    expect(legales.guardar).toHaveBeenCalledWith('terminos', expect.anything(), V1);
    expect(revalidationGateway.revalidate).toHaveBeenCalledWith(
      expect.objectContaining({ paths: expect.arrayContaining(['/es/terminos']) }),
    );
  });

  it('si la traducción falla, guarda el español y marca el inglés pendiente', async () => {
    const { app, translator } = montar();
    vi.mocked(translator.translate).mockResolvedValue({ outputs: [], hasErrors: true });
    const res = await request(app)
      .put(LEGAL)
      .set(admin)
      .send({ ...cuerpo, updatedAt: null });
    expect(res.status).toBe(200);
    expect(res.body.data.secciones[1].cuerpo).toMatchObject({
      es: 'Uno cambiado',
      en: '',
      enPendiente: true,
    });
  });

  it('responde 409 si cambió y 422 sin puntos o con un punto vacío', async () => {
    const { app, legales } = montar({ legal: GUARDADO });
    for (const secciones of [[], [{ id: 'a', titulo: { es: 'A' }, cuerpo: { es: '' } }]]) {
      const res = await request(app)
        .put(LEGAL)
        .set(admin)
        .send({ ...cuerpo, secciones });
      expect(res.status).toBe(422);
    }
    vi.mocked(legales.guardar).mockRejectedValue(new ApiError(errorCode.conflict, 'cambió'));
    expect((await request(app).put(LEGAL).set(admin).send(cuerpo)).status).toBe(409);
  });
});

describe('Empresas aliadas (US4.7)', () => {
  const previa: AliadosDto = {
    empresas: [
      { id: 'a', nombre: 'Uno', logo: logo('uno-320.webp') },
      { id: 'b', nombre: 'Dos', logo: logo('dos-320.webp') },
    ],
    updatedAt: V1,
  };

  it('sin guardar nada devuelve la lista vacía', async () => {
    const { app } = montar();
    const res = await request(app).get(ALIADOS).set(interno);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ empresas: [], updatedAt: null });
  });

  it('guarda, revalida la portada y borra solo los logos sin uso', async () => {
    const { app, mediaStorage, revalidationGateway } = montar({ aliados: previa });
    const res = await request(app)
      .put(ALIADOS)
      .set(admin)
      .send({
        empresas: [
          { id: 'b', nombre: ' Dos ', enlace: 'https://dos.co', logo: logo('dos-320.webp') },
        ],
        updatedAt: V1,
      });
    expect(res.status).toBe(200);
    expect(res.body.data.empresas[0].nombre).toBe('Dos');
    expect(mediaStorage.deleteDerivados).toHaveBeenCalledWith(['uno-320.webp'], 'foto');
    expect(revalidationGateway.revalidate).toHaveBeenCalledWith(
      expect.objectContaining({ paths: ['/es', '/en'] }),
    );
  });

  it('un conflicto no borra ningún logo', async () => {
    const { app, aliados, mediaStorage } = montar({ aliados: previa });
    vi.mocked(aliados.guardar).mockRejectedValue(new ApiError(errorCode.conflict, 'cambió'));
    const res = await request(app).put(ALIADOS).set(admin).send({ empresas: [], updatedAt: V2 });
    expect(res.status).toBe(409);
    expect(mediaStorage.deleteDerivados).not.toHaveBeenCalled();
  });

  it('si falla el borrado de un logo, la lista queda guardada', async () => {
    const { app, mediaStorage } = montar({ aliados: previa });
    vi.mocked(mediaStorage.deleteDerivados).mockRejectedValue(new Error('R2 caído'));
    const res = await request(app).put(ALIADOS).set(admin).send({ empresas: [], updatedAt: V1 });
    expect(res.status).toBe(200);
  });

  it('exige sesión y rechaza enlaces que no son web', async () => {
    const { app } = montar();
    const envio = (enlace: string) => ({
      empresas: [{ id: 'a', nombre: 'Uno', enlace }],
      updatedAt: null,
    });
    const sinSesion = await request(app).put(ALIADOS).set(interno).send(envio('https://uno.co'));
    expect(sinSesion.status).toBe(401);
    const peligroso = await request(app).put(ALIADOS).set(admin).send(envio('javascript:alert(1)'));
    expect(peligroso.status).toBe(422);
  });
});
