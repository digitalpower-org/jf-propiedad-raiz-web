import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { PropertyDto } from '../../application/ports/properties-repository';
import { createFirestorePropertiesRepository } from './firestore-properties-repository';

const projectId = 'demo-t10-restore';
const expiryIso = '2026-12-12T12:34:56.789Z';
const expiresAt = Timestamp.fromDate(new Date(expiryIso));
const date = '2026-11-12T12:34:56.789Z';
const retention = { expiresAt, deletedAt: Timestamp.fromDate(new Date(date)) };
const fixture = {
  codigo: 'JF-0001',
  slug: 'casa-jf-0001',
  titulo: { es: 'Casa' },
  operacion: 'VENTA',
  tipo: 'CASA',
  destacada: false,
  createdAt: date,
  updatedAt: date,
  fechaPublicacion: date,
  fotos: [{ derivados: [{ clave: 'foto.webp', ancho: 320 }] }],
  panoramas: [{ derivados: [{ clave: 'panorama.webp', ancho: 640 }] }],
};
const branches = [
  { rama: 'transición', status: 'DELETED', fields: retention },
  { rama: 'limpieza', status: 'ACTIVE', fields: { deletedAt: null, expiresAt: 'legado' } },
  { rama: 'no-op', status: 'HIDDEN', fields: {} },
] as const;

describe.runIf(process.env['PROPERTY_RESTORE_EMULATOR'] === '1')('repositorio con emulador', () => {
  let app: App;
  let db: Firestore;

  beforeAll(async () => {
    if (!/^127\.0\.0\.1:\d+$/.test(process.env['FIRESTORE_EMULATOR_HOST'] ?? '')) {
      throw new Error('Las pruebas de restore requieren Firestore en loopback');
    }
    app = initializeApp({ projectId }, projectId);
    db = getFirestore(app);
    expect((await db.collection('properties').get()).size).toBe(0);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (!db) return;
    const collection = db.collection('properties');
    const { docs } = await collection.get();
    await Promise.all(docs.map(({ ref }) => ref.delete()));
    expect((await collection.get()).size).toBe(0);
  });

  afterAll(async () => {
    if (app) await deleteApp(app);
  });

  async function leased(status: PropertyDto['status'], fields: Readonly<Record<string, unknown>>) {
    let now = Date.parse('2026-12-01T00:00:00.123Z');
    const repo = createFirestorePropertiesRepository(db, () => now);
    const ref = db.doc('properties/canonical');
    await ref.set({ ...fixture, status, ...fields });
    const lock = await repo.acquireTransitionLock(fixture.slug);
    expect(lock.id).toBe(ref.id);
    return { repo, ref, lock, advanceToExpiry: () => (now = lock.lockExpiresAtMs) };
  }

  it('restaura DELETED a HIDDEN, elimina retención y preserva publicación, código y medios', async () => {
    const { repo, ref, lock } = await leased('DELETED', retention);
    await repo.enterTransitionMedia(lock.id, lock.lockToken);

    const { property } = await repo.restore(lock.id, { lockToken: lock.lockToken });

    const restored = { ...fixture, status: 'HIDDEN', updatedAt: '2026-12-01T00:00:00.123Z' };
    expect(property).toMatchObject({ ...restored, id: lock.id });
    expect((await ref.get()).data()).toEqual({
      ...restored,
      transitionLockPhase: 'media',
      transitionLockToken: lock.lockToken,
      transitionLockExpiresAt: Timestamp.fromMillis(lock.lockExpiresAtMs),
    });
    expect(property).not.toHaveProperty('expiresAt');
    expect(property).not.toHaveProperty('deletedAt');
  });

  it('limpia retención residual de ACTIVE sin volverlo HIDDEN', async () => {
    const { repo, ref, lock } = await leased('ACTIVE', { expiresAt: null, deletedAt: 'legado' });

    const { property } = await repo.restore(lock.id, { lockToken: lock.lockToken });

    const data = (await ref.get()).data();
    expect(property.status).toBe('ACTIVE');
    expect(data).toMatchObject({ status: 'ACTIVE', updatedAt: '2026-12-01T00:00:00.123Z' });
    expect(data).not.toHaveProperty('expiresAt');
    expect(data).not.toHaveProperty('deletedAt');
  });

  it('no escribe si HIDDEN ya está sin campos de retención', async () => {
    const { repo, ref, lock } = await leased('HIDDEN', {});
    const before = await ref.get();

    const { property } = await repo.restore(lock.id, { lockToken: lock.lockToken });

    expect(property).toMatchObject({ status: 'HIDDEN', updatedAt: date });
    expect(before.updateTime).toBeInstanceOf(Timestamp);
    expect((await ref.get()).updateTime).toEqual(before.updateTime);
  });

  describe.each(branches)('$rama', ({ status, fields }) => {
    it.each(['vencido', 'reemplazado'])('rechaza el token %s sin escribir', async (kind) => {
      const { repo, ref, lock, advanceToExpiry } = await leased(status, fields);
      advanceToExpiry();
      if (kind === 'reemplazado') {
        const current = await repo.acquireTransitionLock(lock.id);
        expect(current.lockToken).not.toBe(lock.lockToken);
      }
      const before = await ref.get();

      await expect(repo.restore(lock.id, { lockToken: lock.lockToken })).rejects.toMatchObject({
        code: 'CONFLICT',
      });

      expect((await ref.get()).updateTime).toEqual(before.updateTime);
    });

    it('vuelve a comprobar la expiración cuando el SDK reintenta', async () => {
      const { repo, ref, lock, advanceToExpiry } = await leased(status, fields);
      const before = await ref.get();
      const runTransaction = db.runTransaction.bind(db);
      let attempts = 0;
      vi.spyOn(db, 'runTransaction').mockImplementationOnce((action) =>
        runTransaction(async (tx) => {
          attempts += 1;
          const result = await action(tx);
          if (attempts !== 1) return result;
          advanceToExpiry();
          throw Object.assign(new Error('ABORTED de prueba antes del commit'), { code: 10 });
        }),
      );

      await expect(repo.restore(lock.id, { lockToken: lock.lockToken })).rejects.toMatchObject({
        code: 'CONFLICT',
      });
      expect(attempts).toBe(2);
      expect((await ref.get()).updateTime).toEqual(before.updateTime);
    });
  });

  it('decide con el estado transaccional, no con el estado leído al adquirir', async () => {
    const { repo, ref, lock } = await leased('DELETED', retention);
    await ref.update({ status: 'ACTIVE' });

    const { property } = await repo.restore(lock.id, { lockToken: lock.lockToken });

    expect(property.status).toBe('ACTIVE');
    expect((await ref.get()).data()).not.toHaveProperty('expiresAt');
  });

  it('devuelve PROPERTY_NOT_FOUND si desaparece el id, sin resolver otro documento por slug', async () => {
    const { repo, ref, lock } = await leased('DELETED', retention);
    await ref.delete();
    const decoy = db.doc('properties/decoy');
    await decoy.set({ ...fixture, status: 'DELETED', slug: lock.id, ...retention });
    const before = await decoy.get();

    await expect(repo.restore(lock.id, { lockToken: lock.lockToken })).rejects.toMatchObject({
      code: 'PROPERTY_NOT_FOUND',
    });

    expect((await ref.get()).exists).toBe(false);
    expect((await decoy.get()).updateTime).toEqual(before.updateTime);
  });

  it('lista solo DELETED y expone solo el vencimiento Timestamp en ISO con milisegundos', async () => {
    const docs = {
      timestamp: { status: 'DELETED', expiresAt },
      undated: { status: 'DELETED' },
      null: { status: 'DELETED', expiresAt: null },
      string: { status: 'DELETED', expiresAt: expiryIso },
      invalid: { status: 'DELETED', expiresAt: { seconds: expiresAt.seconds } },
      active: { status: 'ACTIVE', expiresAt },
      hidden: { status: 'HIDDEN' },
    };
    await Promise.all(
      Object.entries(docs).map(([id, row]) =>
        db.doc(`properties/${id}`).set({ ...fixture, ...row }),
      ),
    );
    const repo = createFirestorePropertiesRepository(db);
    const filters = { operacion: ['VENTA', 'ALQUILER'], destacada: [true, false] } as const;

    const { items } = await repo.listAdmin({ ...filters, status: ['DELETED'] });
    const visible = await repo.listAdmin({ ...filters, status: ['ACTIVE', 'HIDDEN'] });

    expect(items.map(({ id }) => id)).toEqual([
      'undated',
      'timestamp',
      'string',
      'null',
      'invalid',
    ]);
    for (const item of items) {
      expect(item.status).toBe('DELETED');
      if (item.id === 'timestamp') expect(item.expiresAt).toBe(expiryIso);
      else expect(item).not.toHaveProperty('expiresAt');
    }
    expect(visible.items.map(({ id }) => id)).toEqual(['hidden', 'active']);
    for (const item of visible.items) expect(item).not.toHaveProperty('expiresAt');
  });
});
