import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { expect } from 'vitest';

const projectId = 'demo-property-t4-seed-repair';
const collections = ['properties', 'services', 'pages'] as const;

export async function catalogDocuments(db: Firestore) {
  const snapshots = await Promise.all(collections.map((name) => db.collection(name).get()));
  return snapshots.flatMap(({ docs }) => docs);
}

export async function withCatalogEmulator(run: (db: Firestore) => Promise<void>): Promise<void> {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env['FIRESTORE_EMULATOR_HOST'] ?? '')) {
    throw new Error('El seed de prueba requiere un emulador Firestore en loopback');
  }
  const app = initializeApp({ projectId }, projectId);
  const db = getFirestore(app);
  try {
    expect(await catalogDocuments(db)).toHaveLength(0);
    try {
      await run(db);
    } finally {
      const docs = await catalogDocuments(db);
      await Promise.all(docs.map(({ ref }) => ref.delete()));
      expect(await catalogDocuments(db)).toHaveLength(0);
    }
  } finally {
    await deleteApp(app);
  }
}
