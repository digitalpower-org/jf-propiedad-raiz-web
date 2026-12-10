import { describe, expect, it, vi } from 'vitest';

import type { Firestore } from 'firebase-admin/firestore';
import { createFirestoreAboutRepository } from './firestore-about-repository';
import type { AboutDtoInput } from '../../application/ports/about-repository';
import { errorCode } from '../../domain/errors/errorCatalog';

interface FakeSnapshot {
  exists: boolean;
  data: () => unknown;
}

interface FakeRef {
  path: string;
  get: () => Promise<FakeSnapshot>;
  set: (data: unknown) => Promise<void>;
}

interface FakeTx {
  get: (ref: FakeRef) => Promise<FakeSnapshot>;
  set: (ref: FakeRef, data: unknown) => Promise<void>;
}

interface FakeFirestore {
  doc: (path: string) => FakeRef;
  runTransaction: (fn: (tx: FakeTx) => Promise<unknown>) => Promise<unknown>;
  _docs: Map<string, unknown>;
}

function makeSnapshot(data: unknown, exists: boolean): FakeSnapshot {
  return { exists, data: () => data };
}

function makeFakeFirestore(): FakeFirestore {
  const docs = new Map<string, unknown>();

  function makeRef(path: string): FakeRef {
    return {
      path,
      get: vi.fn().mockImplementation(async (): Promise<FakeSnapshot> => {
        const data = docs.get(path);
        if (data === undefined) {
          return makeSnapshot(undefined, false);
        }
        return makeSnapshot(data, true);
      }),
      set: vi.fn().mockImplementation(async (data: unknown): Promise<void> => {
        docs.set(path, data);
      }),
    };
  }

  return {
    doc: vi.fn().mockImplementation((path: string): FakeRef => makeRef(path)),
    runTransaction: vi
      .fn()
      .mockImplementation(async (fn: (tx: FakeTx) => Promise<unknown>): Promise<unknown> => {
        const tx: FakeTx = {
          get: vi.fn().mockImplementation(async (ref: FakeRef): Promise<FakeSnapshot> => ref.get()),
          set: vi
            .fn()
            .mockImplementation(async (ref: FakeRef, data: unknown): Promise<void> =>
              ref.set(data),
            ),
        };
        return fn(tx);
      }),
    _docs: docs,
  };
}

const input: AboutDtoInput = {
  titulo: { es: 'Sobre nosotros', en: 'About us', autoTranslate: false },
  extracto: {
    es: 'Somos una inmobiliaria',
    en: 'We are a real estate agency',
    autoTranslate: false,
  },
  secciones: [
    {
      id: 's1',
      titulo: { es: 'Visión', en: 'Vision' },
      cuerpo: { es: 'Ser los mejores', en: 'Be the best' },
    },
  ],
  equipo: [
    {
      id: 'e1',
      nombre: 'Juan Pérez',
      cargo: { es: 'Gerente', en: 'Manager' },
      foto: {
        derivados: [
          { clave: 'foto1-640.webp', ancho: 640, alto: 640 },
          { clave: 'foto1-full.webp', ancho: 1024, alto: 1024 },
        ],
      },
    },
  ],
};

describe('createFirestoreAboutRepository.guardar', () => {
  it('actualiza el documento y devuelve updatedAt nuevo cuando el expectedUpdatedAt coincide', async () => {
    const db = makeFakeFirestore();
    const repo = createFirestoreAboutRepository(db as unknown as Firestore);
    const ref = db.doc('pages/nosotros');
    const existingUpdatedAt = '2024-01-01T00:00:00.000Z';
    await ref.set({ updatedAt: existingUpdatedAt, titulo: { es: 'Viejo' } });

    const resultado = await repo.guardar(input, existingUpdatedAt);

    expect(resultado.updatedAt).not.toBe(existingUpdatedAt);
    expect(resultado.titulo.es).toBe('Sobre nosotros');
    expect(resultado.extracto.es).toBe('Somos una inmobiliaria');
    expect(resultado.secciones).toHaveLength(1);
    expect(resultado.equipo).toHaveLength(1);
    const escrito = db._docs.get('pages/nosotros') as Record<string, unknown>;
    expect(escrito.updatedAt).toBe(resultado.updatedAt);
    expect(escrito.titulo).toEqual({ es: 'Sobre nosotros', en: 'About us', autoTranslate: false });
  });

  it('AC0.5.11 | guarda el enPendiente que decidió la traducción', async () => {
    const db = makeFakeFirestore();
    const repo = createFirestoreAboutRepository(db as unknown as Firestore);
    const existingUpdatedAt = '2024-01-01T00:00:00.000Z';
    await db.doc('pages/nosotros').set({ updatedAt: existingUpdatedAt, titulo: { es: 'Viejo' } });

    await repo.guardar(
      {
        ...input,
        titulo: { es: 'Nuevo', en: 'About us', autoTranslate: false, enPendiente: true },
      },
      existingUpdatedAt,
    );

    const escrito = db._docs.get('pages/nosotros') as Record<string, unknown>;
    expect(escrito.titulo).toEqual({
      es: 'Nuevo',
      en: 'About us',
      autoTranslate: false,
      enPendiente: true,
    });
  });

  it('crea el documento si aún no existe (la lectura sirvió el seed por defecto)', async () => {
    const db = makeFakeFirestore();
    const repo = createFirestoreAboutRepository(db as unknown as Firestore);

    const resultado = await repo.guardar(input, '2026-12-05T10:00:00.000Z');

    const escrito = db._docs.get('pages/nosotros') as Record<string, unknown>;
    expect(escrito.updatedAt).toBe(resultado.updatedAt);
    expect(resultado.titulo.es).toBe('Sobre nosotros');
  });

  it('acepta el primer guardado de un documento sembrado sin updatedAt', async () => {
    const db = makeFakeFirestore();
    const repo = createFirestoreAboutRepository(db as unknown as Firestore);
    await db.doc('pages/nosotros').set({ titulo: { es: 'Sembrado' } });

    const resultado = await repo.guardar(input, '2026-12-05T10:00:00.000Z');

    expect(resultado.titulo.es).toBe('Sobre nosotros');
  });

  it('compara un updatedAt guardado como Timestamp de Firestore', async () => {
    const db = makeFakeFirestore();
    const repo = createFirestoreAboutRepository(db as unknown as Firestore);
    const fecha = new Date('2024-01-01T00:00:00.000Z');
    await db.doc('pages/nosotros').set({ updatedAt: { toDate: () => fecha } });

    await expect(repo.guardar(input, fecha.toISOString())).resolves.toBeDefined();
    await db.doc('pages/nosotros').set({ updatedAt: { toDate: () => fecha } });
    await expect(repo.guardar(input, '2024-01-02T00:00:00.000Z')).rejects.toMatchObject({
      code: errorCode.conflict,
    });
  });

  it('lanza ApiError con código CONFLICT cuando updatedAt está desactualizado', async () => {
    const db = makeFakeFirestore();
    const repo = createFirestoreAboutRepository(db as unknown as Firestore);
    const ref = db.doc('pages/nosotros');
    await ref.set({ updatedAt: '2024-01-01T00:00:00.000Z' });

    await expect(repo.guardar(input, '2024-01-02T00:00:00.000Z')).rejects.toMatchObject({
      code: errorCode.conflict,
    });
  });
});

describe('createFirestoreAboutRepository.obtener | foto de integrante (AC4.5.2)', () => {
  it('lee la foto con sus derivados e ignora la forma vieja de solo una clave', async () => {
    const db = makeFakeFirestore();
    const repo = createFirestoreAboutRepository(db as unknown as Firestore);
    const derivados = [{ clave: 'f-640.webp', ancho: 640, alto: 640 }];
    await db.doc('pages/nosotros').set({
      titulo: { es: 'Nosotros' },
      extracto: { es: 'Extracto' },
      secciones: [],
      equipo: [
        { id: 'e1', nombre: 'Juan', cargo: { es: 'Gerente' }, foto: { derivados } },
        { id: 'e2', nombre: 'Ana', cargo: { es: 'Asesora' }, foto: 'clave-vieja.jpg' },
      ],
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const about = await repo.obtener();

    expect(about?.equipo[0]?.foto).toEqual({ derivados });
    expect(about?.equipo[1]?.foto).toBeUndefined();
  });
});
