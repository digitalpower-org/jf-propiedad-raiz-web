import { describe, expect, it, vi } from 'vitest';

import type { Firestore } from 'firebase-admin/firestore';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { createFirestorePropertiesRepository } from './firestore-properties-repository';
import type { CrearPropertyInputDto } from '../../application/ports/properties-repository';
import { errorCode } from '../../domain/errors/errorCatalog';
import { errPropertyNotFound } from '../../domain/errors/error-messages';
import { ActualizarPropertyUseCase } from '../../application/use-cases/properties/actualizar-property';
import { conLeaseDeTransicion } from '../../application/use-cases/properties/lease-transicion';
import { RevalidateContent } from '../../application/revalidation/revalidate-content';
import { TranslationService } from '../../application/translation/translation-service';
import { NoopLogger } from '../logging/noop-logger';

function makeMockDocSnapshot(data: unknown, exists = true, docId = 'doc-1') {
  return {
    exists,
    id: docId,
    data: () => data,
  } as unknown as { exists: boolean; id: string; data: () => unknown };
}

type ColeccionQueryMock = {
  _calls: { method: string; args: unknown[] }[];
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  startAfter: ReturnType<typeof vi.fn>;
  get: ReturnType<typeof vi.fn>;
};

function hasUndefinedValues(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasUndefinedValues);
  if (value !== null && typeof value === 'object') {
    return Object.values(value).some(hasUndefinedValues);
  }
  return value === undefined;
}

function makeMockFirestore(retryAtCommit?: () => void): Firestore & {
  _docs: Map<string, Record<string, unknown>>;
  _collectionQuery: ColeccionQueryMock;
} {
  const docs = new Map<string, Record<string, unknown>>();
  docs.set('counters/property', { secuencial: 0 });
  const collectionQuery: ColeccionQueryMock = {
    _calls: [],
    where: vi.fn().mockImplementation(function (...args: unknown[]) {
      collectionQuery._calls.push({ method: 'where', args });
      return collectionQuery;
    }),
    limit: vi.fn().mockImplementation(function (...args: unknown[]) {
      collectionQuery._calls.push({ method: 'limit', args });
      return collectionQuery;
    }),
    orderBy: vi.fn().mockImplementation(function (...args: unknown[]) {
      collectionQuery._calls.push({ method: 'orderBy', args });
      return collectionQuery;
    }),
    startAfter: vi.fn().mockImplementation(function (...args: unknown[]) {
      collectionQuery._calls.push({ method: 'startAfter', args });
      return collectionQuery;
    }),
    get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
  };

  function makeDocRef(path: string) {
    return {
      id: path.split('/').pop(),
      path,
      get: vi.fn().mockImplementation(() => {
        const existing = docs.get(path);
        return Promise.resolve(
          existing
            ? makeMockDocSnapshot(existing, true, path.split('/').pop())
            : makeMockDocSnapshot(null, false, path.split('/').pop()),
        );
      }),
      set: vi.fn().mockImplementation((data: unknown) => {
        docs.set(path, data as Record<string, unknown>);
        return Promise.resolve();
      }),
      update: vi.fn().mockImplementation((data: unknown) => {
        const current = (docs.get(path) ?? {}) as Record<string, unknown>;
        docs.set(path, { ...current, ...(data as Record<string, unknown>) });
        return Promise.resolve();
      }),
    };
  }

  return {
    collection: vi.fn().mockReturnValue(collectionQuery),
    doc: vi.fn().mockImplementation(makeDocRef),
    runTransaction: vi.fn().mockImplementation(
      async (
        fn: (tx: {
          get: (ref: { path: string }) => Promise<{
            exists: boolean;
            id: string;
            data: () => unknown;
          }>;
          set: (ref: { path: string }, data: unknown, options?: unknown) => Promise<void>;
          update: (ref: { path: string }, data: unknown) => Promise<void>;
        }) => Promise<unknown>,
      ) => {
        async function attempt(commit?: () => void) {
          const writes: (() => void)[] = [];
          const tx = {
            get: vi.fn().mockImplementation((ref: { path: string }) => {
              if (writes.length) {
                throw new Error(
                  'Firestore transactions require all reads to be executed before all writes.',
                );
              }
              const existing = docs.get(ref.path);

              return Promise.resolve(
                existing
                  ? makeMockDocSnapshot(existing, true, ref.path.split('/').pop())
                  : makeMockDocSnapshot(null, false, ref.path.split('/').pop()),
              );
            }),
            set: vi.fn().mockImplementation((ref: { path: string }, data: unknown) => {
              writes.push(() => docs.set(ref.path, data as Record<string, unknown>));
              return Promise.resolve();
            }),
            update: vi
              .fn()
              .mockImplementation((ref: { path: string }, data: Record<string, unknown>) => {
                writes.push(() => {
                  const current = { ...docs.get(ref.path) };
                  for (const [key, value] of Object.entries(data)) {
                    if (value instanceof FieldValue && value.isEqual(FieldValue.delete()))
                      delete current[key];
                    else current[key] = value;
                  }
                  docs.set(ref.path, current);
                });
                return Promise.resolve();
              }),
          };
          const result = await fn(tx);
          if (commit) commit();
          else writes.forEach((write) => write());
          return result;
        }
        if (retryAtCommit) await attempt(retryAtCommit);
        return attempt();
      },
    ),
    _docs: docs,
    _collectionQuery: collectionQuery,
  } as unknown as Firestore & {
    _docs: Map<string, Record<string, unknown>>;
    _collectionQuery: ColeccionQueryMock;
  };
}

describe('createFirestorePropertiesRepository', () => {
  it('crea una propiedad y genera código secuencial', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.create({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa en venta' },
      precio: 150000000,
      departamento: 'Antioquia',
      municipio: 'Medellín',
    });

    expect(resultado.property.codigo).toMatch(/^JF-\d{4}$/);
    expect(resultado.property.slug).toMatch(/^casa-en-venta-JF-/);
    expect(resultado.property.status).toBe('HIDDEN');
    expect(db.collection).toHaveBeenCalledWith('properties');
  });

  it('omite campos opcionales ausentes al crear una propiedad', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    await repo.create({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'x' },
      precio: 1,
      departamento: 'Antioquia',
      municipio: 'Medellín',
    });

    const documento = [...db._docs.entries()].find(([ruta]) => ruta.startsWith('properties/'));

    expect(documento).toBeDefined();
    expect(hasUndefinedValues(documento?.[1])).toBe(false);
  });

  it('crea una propiedad preservando autoTranslate y enPendiente en titulo', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.create({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa en venta', en: 'House for sale', autoTranslate: false },
      precio: 150000000,
      departamento: 'Antioquia',
      municipio: 'Medellín',
    });

    expect(resultado.property.titulo.es).toBe('Casa en venta');
    expect(resultado.property.titulo.en).toBe('House for sale');
    expect(resultado.property.titulo.autoTranslate).toBe(false);
    expect(resultado.property.titulo.enPendiente).toBe(false);
  });

  it('crea una propiedad con autoTranslate true y sin en -> enPendiente true', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.create({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa en venta', autoTranslate: true },
      precio: 150000000,
      departamento: 'Antioquia',
      municipio: 'Medellín',
    });

    expect(resultado.property.titulo.es).toBe('Casa en venta');
    expect(resultado.property.titulo.en).toBeUndefined();
    expect(resultado.property.titulo.autoTranslate).toBe(true);
    expect(resultado.property.titulo.enPendiente).toBe(true);
  });

  it('crea una propiedad con descripcion, acabados, puntosInteres y proyecto.etapa', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    const input: CrearPropertyInputDto = {
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa en venta' },
      descripcion: { es: 'Descripción', autoTranslate: true },
      precio: 150000000,
      departamento: 'Antioquia',
      municipio: 'Medellín',
      acabados: { es: 'Acabados de lujo', autoTranslate: true },
      puntosInteres: [
        { categoria: 'EDUCACION', etiqueta: { es: 'Colegio cercano', autoTranslate: true } },
        { etiqueta: { es: 'Parque personalizado', en: 'Custom park' } },
      ],
      proyecto: { etapa: { es: 'En construcción', autoTranslate: true } },
    };

    const resultado = await repo.create(input);

    expect(resultado.property.descripcion).toEqual({
      es: 'Descripción',
      autoTranslate: true,
      enPendiente: true,
    });
    expect(resultado.property.acabados).toEqual({
      es: 'Acabados de lujo',
      autoTranslate: true,
      enPendiente: true,
    });
    expect(resultado.property.puntosInteres).toEqual([
      {
        categoria: 'EDUCACION',
        etiqueta: { es: 'Colegio cercano', autoTranslate: true, enPendiente: true },
      },
      {
        etiqueta: {
          es: 'Parque personalizado',
          en: 'Custom park',
          autoTranslate: undefined,
          enPendiente: false,
        },
      },
    ]);
    expect(resultado.property.proyecto?.etapa).toEqual({
      es: 'En construcción',
      autoTranslate: true,
      enPendiente: true,
    });
  });

  it('findByIdOrSlug devuelve null si no existe', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.findByIdOrSlug('inexistente', true);

    expect(resultado).toBeNull();
  });

  it('findByIdOrSlug público: HIDDEN solo con sesión y DELETED nunca (AC1.7.7)', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const base = { codigo: 'JF-0009', slug: 'x', titulo: { es: 'X' }, operacion: 'VENTA' };
    db._docs.set('properties/oculto', { ...base, status: 'HIDDEN' });
    db._docs.set('properties/borrado', { ...base, status: 'DELETED' });

    expect(await repo.findByIdOrSlug('oculto', true)).toBeNull();
    expect((await repo.findByIdOrSlug('oculto', true, true))?.property.status).toBe('HIDDEN');
    expect(await repo.findByIdOrSlug('borrado', true, true)).toBeNull();
    expect((await repo.findByIdOrSlug('borrado', false, true))?.property.status).toBe('DELETED');
  });

  it('listPublico devuelve items vacíos por defecto', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.listPublico({
      operacion: 'VENTA',
      destacada: false,
    });

    expect(resultado.items).toEqual([]);
    expect(resultado.nextCursor).toBeUndefined();
  });

  it('update lanza error si el documento no existe', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    await expect(repo.update('inexistente', { precio: 200000000 })).rejects.toThrow(
      'Inmueble no encontrado: inexistente',
    );
  });

  it('update preserva autoTranslate y enPendiente en campos traducibles', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    // Primero crear una propiedad
    const creado = await repo.create({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa original', autoTranslate: true },
      precio: 150000000,
      departamento: 'Antioquia',
      municipio: 'Medellín',
    });

    // Actualizar solo el precio
    const actualizado = await repo.update(creado.property.id, { precio: 200000000 });

    // Verificar que se preservan los campos traducibles
    expect(actualizado.property.titulo.es).toBe('Casa original');
    expect(actualizado.property.titulo.autoTranslate).toBe(true);
    expect(actualizado.property.titulo.enPendiente).toBe(true);
  });

  it('update actualiza campos traducibles con nuevos valores', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    const creado = await repo.create({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa original', autoTranslate: true },
      descripcion: { es: 'Descripción original', autoTranslate: true },
      precio: 150000000,
      departamento: 'Antioquia',
      municipio: 'Medellín',
    });

    const actualizado = await repo.update(creado.property.id, {
      titulo: { es: 'Casa actualizada', en: 'Updated house', autoTranslate: false },
      descripcion: { es: 'Nueva descripción', autoTranslate: true },
    });

    expect(actualizado.property.titulo).toEqual({
      es: 'Casa actualizada',
      en: 'Updated house',
      autoTranslate: false,
      enPendiente: false,
    });
    expect(actualizado.property.descripcion).toEqual({
      es: 'Nueva descripción',
      autoTranslate: true,
      enPendiente: true,
    });
  });

  it('AC0.5.11 | update guarda el enPendiente que decidió la traducción (automática apagada)', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const creado = await repo.create({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa original', en: 'Original house', autoTranslate: true },
      precio: 150000000,
      departamento: 'Antioquia',
      municipio: 'Medellín',
    });

    // El español cambió con la traducción automática apagada: se conserva el inglés anterior y
    // el campo queda «Pendiente» aunque tenga inglés.
    const actualizado = await repo.update(creado.property.id, {
      titulo: { es: 'Casa nueva', en: 'Original house', autoTranslate: false, enPendiente: true },
    });

    expect(actualizado.property.titulo).toEqual({
      es: 'Casa nueva',
      en: 'Original house',
      autoTranslate: false,
      enPendiente: true,
    });
    const leido = await repo.findByIdOrSlug(creado.property.id, false, true);
    expect(leido?.property.titulo.enPendiente).toBe(true);
  });

  it('update devuelve el inmueble actualizado sin leer después de escribir en la transacción', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const creado = await repo.create({
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa sin lectura posterior' },
      precio: 150000000,
      departamento: 'Antioquia',
      municipio: 'Medellín',
    });

    const actualizado = await repo.update(creado.property.id, { precio: 200000000 });

    expect(actualizado.property.precio).toBe(200000000);
  });

  it('create guarda el enlace de Google Maps y update lo cambia; la ficha lo devuelve (AC1.7.13)', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const creado = await repo.create({
      operacion: 'VENTA',
      tipo: 'APARTAMENTO',
      titulo: { es: 'Apartamento con ubicación' },
      precio: 300000000,
      departamento: 'Antioquia',
      municipio: 'Rionegro',
      enlaceMapa: 'https://maps.app.goo.gl/AbCdEf123456',
    });
    expect(creado.property.enlaceMapa).toBe('https://maps.app.goo.gl/AbCdEf123456');

    const nuevo = 'https://www.google.com/maps/place/Rionegro';
    const actualizado = await repo.update(creado.property.id, { enlaceMapa: nuevo });
    expect(actualizado.property.enlaceMapa).toBe(nuevo);

    const leido = await repo.findByIdOrSlug(creado.property.id, false, true);
    expect(leido?.property.enlaceMapa).toBe(nuevo);
  });

  it('ignora un enlace guardado que no es de Google Maps (AC1.7.13)', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const { property } = await repo.create({
      operacion: 'VENTA',
      tipo: 'APARTAMENTO',
      titulo: { es: 'Apartamento' },
      precio: 300000000,
      departamento: 'Antioquia',
      municipio: 'Rionegro',
    });
    const ruta = `properties/${property.id}`;
    db._docs.set(ruta, { ...db._docs.get(ruta), enlaceMapa: 'https://ejemplo.com/maps' });

    const leido = await repo.findByIdOrSlug(property.id, false, true);
    expect(leido?.property).not.toHaveProperty('enlaceMapa');
  });

  it('create guarda la condición y update la cambia; la ficha la devuelve', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const creado = await repo.create({
      operacion: 'VENTA',
      tipo: 'APARTAMENTO',
      titulo: { es: 'Apartamento en obra gris' },
      precio: 300000000,
      departamento: 'Antioquia',
      municipio: 'Rionegro',
      condicion: 'OBRA_GRIS',
    });
    expect(creado.property.condicion).toBe('OBRA_GRIS');

    const actualizado = await repo.update(creado.property.id, { condicion: 'A_ESTRENAR' });
    expect(actualizado.property.condicion).toBe('A_ESTRENAR');

    const leido = await repo.findByIdOrSlug(creado.property.id, false, true);
    expect(leido?.property.condicion).toBe('A_ESTRENAR');
  });

  it('AC0.4.7 | el enlace conserva las letras con tilde y la ñ, sin el acento', async () => {
    const repo = createFirestorePropertiesRepository(makeMockFirestore());
    const { property } = await repo.create({
      operacion: 'VENTA',
      tipo: 'FINCA',
      titulo: { es: 'Cabaña con jardín en El Peñol' },
      precio: 1,
      departamento: 'Antioquia',
      municipio: 'El Peñol',
    });
    expect(property.slug).toBe('cabana-con-jardin-en-el-penol-JF-0001');
  });

  it('AC4.1.13 | update con null borra el dato opcional del documento y de la respuesta', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const opcionales = {
      estrato: 4,
      predial: 900000,
      administracion: 250000,
      antiguedad: '2018',
      condicion: 'USADO',
      areaConstruida: 85.5,
      areaLote: 120,
      dormitorios: 3,
      banos: 2,
      parqueaderos: 1,
      deposito: 1,
      enlaceMapa: 'https://maps.app.goo.gl/AbCdEf123456',
    } as const;
    const { property } = await repo.create({
      operacion: 'VENTA',
      tipo: 'APARTAMENTO',
      titulo: { es: 'Apartamento' },
      precio: 300000000,
      departamento: 'Antioquia',
      municipio: 'Rionegro',
      ...opcionales,
    });

    const actualizado = await repo.update(property.id, {
      estrato: null,
      predial: null,
      administracion: null,
      antiguedad: null,
      condicion: null,
      areaConstruida: null,
      areaLote: null,
      dormitorios: null,
      banos: null,
      parqueaderos: null,
      deposito: null,
      enlaceMapa: null,
    });

    const documento = db._docs.get(`properties/${property.id}`);
    const leido = await repo.findByIdOrSlug(property.id, false, true);
    for (const campo of Object.keys(opcionales) as (keyof typeof opcionales)[]) {
      expect(documento).not.toHaveProperty(campo);
      expect(actualizado.property[campo]).toBeUndefined();
      expect(leido?.property[campo]).toBeUndefined();
    }
    expect(actualizado.property.precio).toBe(300000000);
  });

  it('activate, hide y softDelete lanzan PROPERTY_NOT_FOUND si el documento no existe', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const esperado = {
      name: 'ApiError',
      code: errorCode.propertyNotFound,
      message: errPropertyNotFound('inexistente'),
    };

    await expect(repo.activate('inexistente')).rejects.toMatchObject(esperado);
    await expect(repo.hide('inexistente')).rejects.toMatchObject(esperado);
    await expect(
      repo.softDelete('inexistente', { lockToken: 'ajeno', fijarExpiracion: false }),
    ).rejects.toMatchObject(esperado);
  });
});

describe('transiciones de inmuebles', () => {
  const id = 'prop-1';
  const path = `properties/${id}`;
  const slug = 'casa-jf-0001';
  const inicio = Date.parse('2026-12-12T12:34:56.789Z');
  const leaseMs = 600_000;
  const version = '2026-12-01T00:00:00.000Z';
  const conflicto = { code: errorCode.conflict };
  const fotos = [{ derivados: [{ clave: 'foto.webp', ancho: 640 }] }];
  const base = { status: 'HIDDEN', slug, fotos, createdAt: version, updatedAt: version };

  function fixture(campos?: Record<string, unknown>) {
    let ahora = inicio;
    const db = makeMockFirestore();
    db._docs.set(path, { ...base, ...campos });
    db._collectionQuery.get.mockResolvedValue({ empty: false, docs: [{ ref: db.doc(path) }] });
    return {
      db,
      repo: createFirestorePropertiesRepository(db, () => ahora),
      doc: () => db._docs.get(path),
      avanzar: (ms: number) => {
        ahora += ms;
      },
    };
  }

  it('adquiere por slug y escribe la retención del id canónico como Timestamp a 30 días', async () => {
    const { repo, doc } = fixture();
    const lock = await repo.acquireTransitionLock(slug);
    expect(lock).toMatchObject({
      id,
      lockExpiresAtMs: inicio + leaseMs,
      property: { fotos, updatedAt: version },
    });
    expect(doc()).toMatchObject({
      transitionLockPhase: 'acquired',
      transitionLockExpiresAt: Timestamp.fromMillis(inicio + leaseMs),
      updatedAt: version,
    });

    const result = await repo.softDelete(lock.id, {
      lockToken: lock.lockToken,
      fijarExpiracion: true,
    });

    expect(doc()).toMatchObject({
      status: 'DELETED',
      deletedAt: Timestamp.fromMillis(inicio),
      expiresAt: Timestamp.fromMillis(Date.parse('2027-01-11T12:34:56.789Z')),
      updatedAt: '2026-12-12T12:34:56.789Z',
    });
    expect(result.property).not.toHaveProperty('deletedAt');
    expect(result.property).not.toHaveProperty('expiresAt');
    expect(result.property).not.toHaveProperty('transitionLockToken');
  });

  it.each([true, false])(
    'reintento con fijarExpiracion=%s no escribe si la retención ya coincide',
    async (fijarExpiracion) => {
      const { repo, doc } = fixture({
        status: 'DELETED',
        deletedAt: Timestamp.fromMillis(inicio - 1000),
        ...(fijarExpiracion && { expiresAt: Timestamp.fromMillis(inicio + 1000) }),
      });
      const { lockToken } = await repo.acquireTransitionLock(id);
      const antes = doc();

      const { property } = await repo.softDelete(id, { lockToken, fijarExpiracion });

      expect(doc()).toBe(antes);
      expect(property.updatedAt).toBe(version);
    },
  );

  it('un archivo parcial retira el vencimiento confirmado sin cambiar la fecha original', async () => {
    const deletedAt = new Timestamp(1780000000, 654321000);
    const { repo, doc } = fixture({
      status: 'DELETED',
      deletedAt,
      expiresAt: Timestamp.fromMillis(inicio + 1000),
    });
    const { lockToken } = await repo.acquireTransitionLock(id);

    await repo.softDelete(id, { lockToken, fijarExpiracion: false });

    expect(doc()).not.toHaveProperty('expiresAt');
    expect(doc()).toMatchObject({ deletedAt, updatedAt: '2026-12-12T12:34:56.789Z' });
  });

  it.each(['2026-10-01T00:00:00.000Z', new Date('2026-10-01T00:00:00.000Z')])(
    'normaliza la fecha legada %s sin extender un plazo pasado',
    async (deletedAt) => {
      const { repo, doc } = fixture({ status: 'DELETED', deletedAt });
      const { lockToken } = await repo.acquireTransitionLock(id);

      await repo.softDelete(id, { lockToken, fijarExpiracion: true });

      expect(doc()).toMatchObject({
        deletedAt: Timestamp.fromMillis(Date.parse('2026-10-01')),
        expiresAt: Timestamp.fromMillis(Date.parse('2026-10-31')),
      });
    },
  );

  it('reemplaza un lock acquired al vencer y el titular anterior no marca, muta ni libera', async () => {
    const { repo, doc, avanzar } = fixture({
      status: 'DELETED',
      deletedAt: Timestamp.fromMillis(inicio),
    });
    const anterior = await repo.acquireTransitionLock(slug);
    await expect(repo.acquireTransitionLock(id)).rejects.toMatchObject(conflicto);
    avanzar(leaseMs);
    const actual = await repo.acquireTransitionLock(id);
    const antes = doc();

    await expect(repo.enterTransitionMedia(id, anterior.lockToken)).rejects.toMatchObject(
      conflicto,
    );
    await expect(
      repo.softDelete(id, { lockToken: anterior.lockToken, fijarExpiracion: false }),
    ).rejects.toMatchObject(conflicto);
    await expect(repo.releaseTransitionLock(id, anterior.lockToken)).resolves.toBe(false);

    expect(actual.lockToken).not.toBe(anterior.lockToken);
    expect(doc()).toBe(antes);
  });

  it('mantiene ocupada media vencida aunque su titular intente mutar o liberar', async () => {
    const { repo, doc, avanzar } = fixture();
    const { lockToken } = await repo.acquireTransitionLock(id);
    await repo.enterTransitionMedia(id, lockToken);
    avanzar(leaseMs);

    await expect(repo.acquireTransitionLock(id)).rejects.toMatchObject(conflicto);
    await expect(repo.softDelete(id, { lockToken, fijarExpiracion: true })).rejects.toMatchObject(
      conflicto,
    );
    await expect(repo.releaseTransitionLock(id, lockToken)).resolves.toBe(false);

    expect(doc()).toMatchObject({
      status: 'HIDDEN',
      transitionLockToken: lockToken,
      transitionLockPhase: 'media',
      updatedAt: version,
    });
  });

  it('libera un lock media vigente por token sin cambiar la versión de la propiedad', async () => {
    const { repo, doc } = fixture();
    const { lockToken } = await repo.acquireTransitionLock(id);
    await repo.enterTransitionMedia(id, lockToken);

    await expect(repo.releaseTransitionLock(id, lockToken)).resolves.toBe(true);

    expect(doc()).toEqual(base);
  });

  it('una operación sin medios valida el token incluso si no hay TTL y el manifiesto es inválido', async () => {
    const { repo, doc } = fixture({ panoramas: [{ derivados: [] }] });
    const anterior = doc();
    const lock = await repo.acquireTransitionLock(slug);
    const bajoLock = doc();
    const entrar = vi.spyOn(repo, 'enterTransitionMedia');
    await conLeaseDeTransicion(
      {
        lock,
        properties: repo,
        now: () => inicio,
        operacion: 'sin-media',
        logger: new NoopLogger(),
      },
      async (lease) => {
        await expect(
          lease.confirmar(() => repo.retirarExpiracion(lock.id, 'ajeno')),
        ).rejects.toMatchObject(conflicto);
        await lease.confirmar(() => repo.retirarExpiracion(lock.id, lock.lockToken));
        expect(doc()).toBe(bajoLock);
      },
    );
    expect(entrar).not.toHaveBeenCalled();
    expect(doc()).toEqual(anterior);
  });

  it('DELETE parcial por slug exige el token vigente y no programa TTL', async () => {
    const { repo, doc } = fixture();
    const { lockToken } = await repo.acquireTransitionLock(slug);
    await expect(
      repo.softDelete(id, { lockToken: 'ajeno', fijarExpiracion: false }),
    ).rejects.toMatchObject(conflicto);
    expect(doc()).toMatchObject({ status: 'HIDDEN', updatedAt: version });
    await expect(repo.softDelete(id, { lockToken, fijarExpiracion: false })).resolves.toMatchObject(
      {
        property: { id, status: 'DELETED' },
      },
    );
    expect(doc()).not.toHaveProperty('expiresAt');
  });

  it('no resuelve otro inmueble por slug cuando desaparece el id canónico', async () => {
    const { db, repo } = fixture();
    const { lockToken } = await repo.acquireTransitionLock(id);
    db._docs.delete(path);
    const otro = { ...base, slug: id };
    db._docs.set('properties/otro', otro);
    db._collectionQuery.get.mockResolvedValue({ docs: [{ ref: db.doc('properties/otro') }] });

    await expect(repo.softDelete(id, { lockToken, fijarExpiracion: true })).rejects.toMatchObject({
      code: errorCode.propertyNotFound,
    });

    expect(db._docs.get('properties/otro')).toBe(otro);
    expect(db._docs.has(path)).toBe(false);
  });

  it.each([
    { operation: 'activate', intervening: { transitionLockPhase: 'media' } },
    { operation: 'hide', intervening: { status: 'DELETED' } },
  ] as const)(
    '$operation reevalúa la guardia cuando cambia el documento antes de confirmar',
    async ({ operation, intervening }) => {
      const concurrente = { ...base, ...intervening };
      const db = makeMockFirestore(() => db._docs.set(path, concurrente));
      db._docs.set(path, base);
      const repo = createFirestorePropertiesRepository(db, () => inicio);

      await expect(repo[operation](id)).rejects.toMatchObject(conflicto);

      expect(db._docs.get(path)).toBe(concurrente);
    },
  );

  it('relee el reloj al reintentar la mutación, aunque DELETE ya sea un no-op', async () => {
    let ahora = inicio;
    const db = makeMockFirestore(() => {
      ahora += leaseMs;
    });
    const repo = createFirestorePropertiesRepository(db, () => ahora);
    const inicial = {
      ...base,
      status: 'DELETED',
      expiresAt: Timestamp.fromMillis(inicio + 1000),
      transitionLockToken: 'titular',
      transitionLockPhase: 'acquired',
      transitionLockExpiresAt: Timestamp.fromMillis(inicio + leaseMs),
    };
    db._docs.set(path, inicial);

    await expect(
      repo.softDelete(id, { lockToken: 'titular', fijarExpiracion: true }),
    ).rejects.toMatchObject(conflicto);

    expect(db._docs.get(path)).toBe(inicial);
  });

  it.each([
    { target: id, input: { fotos: [] }, status: 'HIDDEN' },
    { target: slug, input: { panoramas: [] }, status: 'HIDDEN' },
    { target: slug, input: { fotos: [] }, status: 'DELETED' },
  ])(
    'bloquea PUT de medios por $target sobre $status aunque la versión coincida',
    async ({ target, input, status }) => {
      const { repo, doc } = fixture({ status });
      if (status === 'HIDDEN') await repo.acquireTransitionLock(id);
      const antes = doc();

      await expect(
        repo.update(target, input, { expectedUpdatedAt: version }),
      ).rejects.toMatchObject(conflicto);

      expect(doc()).toBe(antes);
    },
  );

  it('conserva OCC y permite actualizar campos sin medios bajo lock si la versión es correcta', async () => {
    const { repo } = fixture();
    await repo.acquireTransitionLock(id);
    await expect(
      repo.update(slug, { precio: 10 }, { expectedUpdatedAt: 'versión anterior' }),
    ).rejects.toMatchObject(conflicto);

    await expect(
      repo.update(slug, { precio: 10 }, { expectedUpdatedAt: version }),
    ).resolves.toMatchObject({ property: { id, precio: 10 } });
  });

  it.each([
    { caso: 'bloqueado', cambio: { transitionLockPhase: 'media' }, error: conflicto },
    {
      caso: 'editable',
      cambio: {},
      error: {
        code: errorCode.validationError,
        details: [{ field: 'fotos', issue: 'Se requiere al menos una foto' }],
      },
    },
  ])('PUT vuelve a comprobar el candidato $caso al reintentar', async ({ cambio, error }) => {
    const inicial = {
      ...base,
      status: 'ACTIVE',
      operacion: 'VENTA',
      tipo: 'CASA',
      titulo: { es: 'Casa' },
      departamento: 'Antioquia',
      municipio: 'Medellín',
      precio: 100,
    };
    const concurrente = { ...inicial, fotos: [], ...cambio };
    const db = makeMockFirestore(() => db._docs.set(path, concurrente));
    db._docs.set(path, inicial);
    const logger = new NoopLogger();
    const revalidate = vi.fn();
    const translate = vi.fn().mockResolvedValue({
      hasErrors: false,
      outputs: [{ fieldPath: 'titulo', translated: 'New house' }],
    });
    const useCase = new ActualizarPropertyUseCase(
      createFirestorePropertiesRepository(db, () => inicio),
      new RevalidateContent({ logger, gateway: { revalidate } }),
      { validate: async () => undefined },
      logger,
      new TranslationService({ logger, translator: { translate } }),
      { deleteDerivados: vi.fn() },
    );

    await expect(
      useCase.execute({
        idOrSlug: id,
        input: { panoramas: [], titulo: { es: 'Casa nueva' } },
        expectedUpdatedAt: version,
      }),
    ).rejects.toMatchObject(error);
    expect(db._docs.get(path)).toBe(concurrente);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it('solo la primera activación fija fechaPublicacion, también al operar por slug', async () => {
    const { repo, avanzar } = fixture();
    const primera = await repo.activate(slug);
    expect(primera).toMatchObject({
      primeraActivacion: true,
      fechaPublicacion: '2026-12-12T12:34:56.789Z',
    });
    await expect(repo.hide(slug)).resolves.toMatchObject({ property: { id, status: 'HIDDEN' } });
    avanzar(1000);

    await expect(repo.activate(id)).resolves.toMatchObject({
      primeraActivacion: false,
      fechaPublicacion: primera.fechaPublicacion,
    });
  });
});

describe('listPublico: orden de consulta y cursor', () => {
  it('aplica todos los where antes de cualquier orderBy; precio primero con rango', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    await repo.listPublico({
      operacion: 'VENTA',
      destacada: true,
      precioMin: 100000000,
      precioMax: 200000000,
    });

    const q = db._collectionQuery;
    expect(q.where.mock.calls).toEqual([
      ['operacion', '==', 'VENTA'],
      ['destacada', '==', true],
      ['status', '==', 'ACTIVE'],
      ['precio', '>=', 100000000],
      ['precio', '<=', 200000000],
    ]);
    expect(q.orderBy.mock.calls).toEqual([
      ['precio', 'asc'],
      ['createdAt', 'desc'],
      ['__name__', 'desc'],
    ]);

    const metodos = q._calls.map((llamada) => llamada.method);
    const ultimoWhere = metodos.lastIndexOf('where');
    const primerOrderBy = metodos.indexOf('orderBy');
    expect(primerOrderBy).toBeGreaterThan(ultimoWhere);
  });

  it('sin rango de precio ordena por createdAt y __name__', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    await repo.listPublico({
      operacion: 'VENTA',
      destacada: true,
    });

    const q = db._collectionQuery;
    expect(q.where.mock.calls).toEqual([
      ['operacion', '==', 'VENTA'],
      ['destacada', '==', true],
      ['status', '==', 'ACTIVE'],
    ]);
    expect(q.orderBy.mock.calls).toEqual([
      ['createdAt', 'desc'],
      ['__name__', 'desc'],
    ]);
  });

  it('cursor resuelve el documento por id y startAfter recibe el snapshot', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const cursorId = 'prop-cursor-1';
    db._docs.set(`properties/${cursorId}`, {
      precio: 150000000,
      createdAt: '2024-01-01T00:00:00Z',
    });

    const cursor = Buffer.from(
      JSON.stringify({ createdAt: '2024-01-01T00:00:00Z', id: cursorId }),
    ).toString('base64');

    await repo.listPublico({
      operacion: 'VENTA',
      destacada: true,
      precioMin: 100000000,
      precioMax: 200000000,
      cursor,
    });

    const q = db._collectionQuery;
    expect(db.doc).toHaveBeenCalledWith(`properties/${cursorId}`);
    expect(q.startAfter.mock.calls).toHaveLength(1);
    const [cursorSnap] = q.startAfter.mock.calls[0];
    expect(cursorSnap.exists).toBe(true);
    expect(cursorSnap.id).toBe(cursorId);
  });

  it('cursor de documento inexistente devuelve pagina vacia sin lanzar', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const cursor = Buffer.from(
      JSON.stringify({ createdAt: '2024-01-01T00:00:00Z', id: 'no-existe' }),
    ).toString('base64');

    const resultado = await repo.listPublico({
      operacion: 'VENTA',
      destacada: true,
      precioMin: 100000000,
      precioMax: 200000000,
      cursor,
    });

    expect(resultado).toEqual({ items: [], nextCursor: undefined });
  });
});

describe('listAdmin: consulta, cursor y mapeo', () => {
  it('aplica los tres filtros como in y ordena por createdAt y __name__', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);

    await repo.listAdmin({
      status: ['ACTIVE', 'HIDDEN'],
      operacion: ['VENTA', 'ALQUILER'],
      destacada: [true, false],
      limit: 10,
    });

    const q = db._collectionQuery;
    expect(q.where.mock.calls).toEqual([
      ['status', 'in', ['ACTIVE', 'HIDDEN']],
      ['operacion', 'in', ['VENTA', 'ALQUILER']],
      ['destacada', 'in', [true, false]],
    ]);
    expect(q.orderBy.mock.calls).toEqual([
      ['createdAt', 'desc'],
      ['__name__', 'desc'],
    ]);
    expect(q.limit).toHaveBeenCalledWith(11);
  });

  it('cursor resuelve el documento por id y startAfter recibe el snapshot', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const cursorId = 'prop-cursor-admin';
    db._docs.set(`properties/${cursorId}`, {
      createdAt: '2024-01-01T00:00:00Z',
    });

    const cursor = Buffer.from(
      JSON.stringify({ createdAt: '2024-01-01T00:00:00Z', id: cursorId }),
    ).toString('base64');

    await repo.listAdmin({
      status: ['ACTIVE'],
      operacion: ['VENTA'],
      destacada: [true],
      cursor,
    });

    const q = db._collectionQuery;
    expect(db.doc).toHaveBeenCalledWith(`properties/${cursorId}`);
    expect(q.startAfter.mock.calls).toHaveLength(1);
    const [cursorSnap] = q.startAfter.mock.calls[0];
    expect(cursorSnap.exists).toBe(true);
    expect(cursorSnap.id).toBe(cursorId);
  });

  it('cursor de documento inexistente devuelve pagina vacia sin lanzar', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    const cursor = Buffer.from(
      JSON.stringify({ createdAt: '2024-01-01T00:00:00Z', id: 'no-existe' }),
    ).toString('base64');

    const resultado = await repo.listAdmin({
      status: ['ACTIVE'],
      operacion: ['VENTA'],
      destacada: [true],
      cursor,
    });

    expect(resultado).toEqual({ items: [], nextCursor: undefined });
  });

  it('mapea los items y emite nextCursor solo cuando hay mas de una pagina', async () => {
    const db = makeMockFirestore();
    const repo = createFirestorePropertiesRepository(db);
    db._collectionQuery.get.mockResolvedValue({
      empty: false,
      docs: [
        {
          id: 'p1',
          data: () => ({
            codigo: 'JF-0001',
            slug: 'casa-1',
            titulo: { es: 'Casa', en: 'House' },
            operacion: 'VENTA',
            status: 'ACTIVE',
            destacada: true,
            createdAt: '2024-01-02T00:00:00Z',
            updatedAt: '2024-01-03T00:00:00Z',
          }),
        },
        {
          id: 'p2',
          data: () => ({
            codigo: 'JF-0002',
            slug: 'casa-2',
            titulo: { es: 'Casa 2' },
            operacion: 'ALQUILER',
            status: 'HIDDEN',
            destacada: false,
            createdAt: '2024-01-01T00:00:00Z',
            updatedAt: '2024-01-01T00:00:00Z',
          }),
        },
      ],
    });

    const resultado = await repo.listAdmin({
      status: ['ACTIVE', 'HIDDEN'],
      operacion: ['VENTA', 'ALQUILER'],
      destacada: [true, false],
      limit: 1,
    });

    expect(resultado.items).toHaveLength(1);
    expect(resultado.items[0]).toEqual({
      id: 'p1',
      codigo: 'JF-0001',
      slug: 'casa-1',
      titulo: { es: 'Casa', en: 'House' },
      operacion: 'VENTA',
      status: 'ACTIVE',
      destacada: true,
      createdAt: '2024-01-02T00:00:00Z',
      updatedAt: '2024-01-03T00:00:00Z',
    });
    const expectedCursor = Buffer.from(
      JSON.stringify({ createdAt: '2024-01-02T00:00:00Z', id: 'p1' }),
    ).toString('base64');
    expect(resultado.nextCursor).toBe(expectedCursor);
  });
});

describe('listPublico y getFeatured: mapeo de campos de tarjeta', () => {
  it('listPublico mapea dormitorios, banos, areaConstruida y estrato cuando existen', async () => {
    const db = makeMockFirestore();
    db._collectionQuery.get.mockResolvedValue({
      docs: [
        makeMockDocSnapshot(
          {
            codigo: 'JF-0100',
            slug: 'casa-filtros',
            operacion: 'VENTA',
            tipo: 'CASA',
            titulo: { es: 'Casa filtros', en: 'Filter house' },
            precio: 300000000,
            departamento: 'Antioquia',
            municipio: 'Medellin',
            dormitorios: 3,
            banos: 2,
            areaConstruida: 120,
            estrato: 4,
            condicion: 'A_ESTRENAR',
            areaLote: 300,
            parqueaderos: 2,
            amenidades: ['PISCINA', 'GIMNASIO'],
            fotos: [{ clave: 'f1.jpg', ancho: 800 }],
            destacada: true,
            createdAt: '2024-05-01T00:00:00Z',
          },
          true,
          'prop-1',
        ),
      ],
      empty: false,
    });
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.listPublico({ operacion: 'VENTA', destacada: true });

    expect(resultado.items[0]).toMatchObject({
      id: 'prop-1',
      dormitorios: 3,
      banos: 2,
      areaConstruida: 120,
      estrato: 4,
      condicion: 'A_ESTRENAR',
      areaLote: 300,
      parqueaderos: 2,
      amenidades: ['PISCINA', 'GIMNASIO'],
    });
  });

  it('listPublico omite área de lote, parqueaderos, amenidades y condición con valor inválido (AC2.2.1)', async () => {
    const db = makeMockFirestore();
    db._collectionQuery.get.mockResolvedValue({
      docs: [
        makeMockDocSnapshot(
          {
            codigo: 'JF-0103',
            slug: 'casa-datos-raros',
            operacion: 'VENTA',
            tipo: 'CASA',
            titulo: { es: 'Casa datos raros' },
            precio: 100000000,
            departamento: 'Antioquia',
            municipio: 'Rionegro',
            areaLote: '300',
            parqueaderos: null,
            condicion: 'NUEVO',
            amenidades: ['PISCINA', 7],
            destacada: false,
            createdAt: '2024-05-01T00:00:00Z',
          },
          true,
          'prop-3',
        ),
      ],
      empty: false,
    });
    const repo = createFirestorePropertiesRepository(db);

    const [item] = (await repo.listPublico({ operacion: 'VENTA', destacada: false })).items;

    expect(item).not.toHaveProperty('areaLote');
    expect(item).not.toHaveProperty('parqueaderos');
    expect(item).not.toHaveProperty('condicion');
    expect(item?.amenidades).toEqual(['PISCINA']);
  });

  it('listPublico deja undefined los campos de filtro cuando no existen', async () => {
    const db = makeMockFirestore();
    db._collectionQuery.get.mockResolvedValue({
      docs: [
        makeMockDocSnapshot(
          {
            codigo: 'JF-0101',
            slug: 'casa-sin-filtros',
            operacion: 'VENTA',
            tipo: 'CASA',
            titulo: { es: 'Casa sin filtros' },
            precio: 200000000,
            departamento: 'Antioquia',
            municipio: 'Envigado',
            destacada: false,
            createdAt: '2024-05-01T00:00:00Z',
          },
          true,
          'prop-2',
        ),
      ],
      empty: false,
    });
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.listPublico({ operacion: 'VENTA', destacada: false });

    expect(resultado.items[0]?.dormitorios).toBeUndefined();
    expect(resultado.items[0]?.banos).toBeUndefined();
    expect(resultado.items[0]?.areaConstruida).toBeUndefined();
    expect(resultado.items[0]?.estrato).toBeUndefined();
    expect(resultado.items[0]).not.toHaveProperty('areaLote');
    expect(resultado.items[0]).not.toHaveProperty('parqueaderos');
    expect(resultado.items[0]).not.toHaveProperty('amenidades');
  });

  it('getFeatured mapea dormitorios, banos, areaConstruida y estrato cuando existen', async () => {
    const db = makeMockFirestore();
    db._collectionQuery.get.mockResolvedValue({
      docs: [
        makeMockDocSnapshot(
          {
            codigo: 'JF-0102',
            slug: 'apto-destacado',
            operacion: 'VENTA',
            tipo: 'APARTAMENTO',
            titulo: { es: 'Apto destacado' },
            precio: 450000000,
            departamento: 'Antioquia',
            municipio: 'Medellin',
            dormitorios: 2,
            banos: 2,
            areaConstruida: 80,
            estrato: 5,
            areaLote: 95,
            parqueaderos: 1,
            amenidades: ['CANCHA'],
            destacada: true,
            createdAt: '2024-06-01T00:00:00Z',
          },
          true,
          'prop-3',
        ),
      ],
      empty: false,
    });
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.getFeatured();

    expect(resultado[0]).toMatchObject({
      id: 'prop-3',
      dormitorios: 2,
      banos: 2,
      areaConstruida: 80,
      estrato: 5,
      areaLote: 95,
      parqueaderos: 1,
      amenidades: ['CANCHA'],
    });
  });

  it('getFeatured deja undefined los campos de filtro cuando no existen', async () => {
    const db = makeMockFirestore();
    db._collectionQuery.get.mockResolvedValue({
      docs: [
        makeMockDocSnapshot(
          {
            codigo: 'JF-0103',
            slug: 'apto-sin-filtros',
            operacion: 'ARRIENDO',
            tipo: 'APARTAMENTO',
            titulo: { es: 'Apto sin filtros' },
            precio: 2500000,
            departamento: 'Antioquia',
            municipio: 'Sabaneta',
            destacada: true,
            createdAt: '2024-06-01T00:00:00Z',
          },
          true,
          'prop-4',
        ),
      ],
      empty: false,
    });
    const repo = createFirestorePropertiesRepository(db);

    const resultado = await repo.getFeatured();

    expect(resultado[0]?.dormitorios).toBeUndefined();
    expect(resultado[0]?.banos).toBeUndefined();
    expect(resultado[0]?.areaConstruida).toBeUndefined();
    expect(resultado[0]?.estrato).toBeUndefined();
  });
});
