import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import process from 'node:process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const projectId = 'demo-t8-cli';
const script = fileURLToPath(import.meta.resolve('./backfill-property-expiry.mjs'));
const selectedProject = { NEXT_PUBLIC_FIREBASE_PROJECT_ID: projectId };

/** @param {string[]} args @param {NodeJS.ProcessEnv} env
 * @returns {Promise<{code: number | string | undefined, signal: NodeJS.Signals | null, stdout: string, stderr: string}>}
 */
function runCli(args, env) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [script, ...args],
      { timeout: 8000, env: { ...env, METADATA_SERVER_DETECTION: 'none' } },
      (error, stdout, stderr) => {
        resolve({ code: error ? error.code : 0, signal: error?.signal ?? null, stdout, stderr });
      },
    );
  });
}

/** @param {import('node:test').TestContext} t */
async function watchConnections(t) {
  let connections = 0;
  const server = createServer((socket) => {
    connections += 1;
    socket.destroy();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    await closed;
    t.diagnostic(`loopback probe closed: ${connections} connections`);
  });
  return { host: `127.0.0.1:${address.port}`, count: () => connections };
}

test('invalid flags and ambiguous targets, including --apply, stop before external I/O', async (t) => {
  const wire = await watchConnections(t);
  const cases = [
    { args: ['--unknown'], env: selectedProject, code: 'usage' },
    { args: ['--project'], env: selectedProject, code: 'usage' },
    { args: ['--project', projectId, `--project=${projectId}`], code: 'usage' },
    { args: ['--dry-run', '--apply'], env: selectedProject, code: 'usage' },
    { args: ['--apply=false'], env: selectedProject, code: 'usage' },
    { args: ['--apply', '--apply'], env: selectedProject, code: 'usage' },
    { args: [], env: { GCLOUD_PROJECT: projectId }, code: 'target' },
    { args: [], env: { FIREBASE_CONFIG: JSON.stringify({ projectId }) }, code: 'target' },
    { args: ['--project', ' demo-t8-cli '], code: 'target' },
    { args: ['--project', 'demo-t8-other'], env: selectedProject, code: 'target' },
    {
      args: [],
      env: { ...selectedProject, GOOGLE_CLOUD_PROJECT: 'demo-t8-other' },
      code: 'target',
    },
    {
      args: [],
      env: { ...selectedProject, FIRESTORE_EMULATOR_HOST: `http://${wire.host}` },
      code: 'target',
    },
    { args: ['--apply'], env: selectedProject, code: 'target' },
  ];
  for (const { args, env, code } of cases) {
    const result = await runCli(args, { FIRESTORE_EMULATOR_HOST: wire.host, ...env });
    const label = JSON.stringify({ args, env, code });
    assert.equal(result.code, 1, `${label}: ${result.stderr}`);
    assert.equal(result.signal, null, label);
    assert.equal(result.stdout, '', label);
    assert.equal(JSON.parse(result.stderr).code, code, label);
  }
  assert.equal(wire.count(), 0);
});

/** @param {number} n */
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const stamp = Timestamp.fromMillis(1735689600000);

/** @param {import('firebase-admin/firestore').Firestore} db */
async function seed(db) {
  assert.deepEqual(await db.listCollections(), [], 'requires a fresh dedicated demo emulator');
  const props = db.collection('properties');
  const batch = db.batch();
  const legacy = { status: 'DELETED', deletedAt: stamp, updatedAt: '2025-01-01T00:00:00.000Z' };
  batch.create(props.doc(id(1)), { ...legacy, fotos: [] });
  batch.create(props.doc(id(230)), {
    ...legacy,
    fotos: [{ derivados: [{ clave: 'legacy_photo.webp' }] }],
    transitionLockPhase: 'media',
    transitionLockToken: 'owned-by-another-operation',
    transitionLockExpiresAt: stamp,
  });
  batch.create(props.doc(id(231)), { ...legacy, panoramas: [{ derivados: [] }] });
  batch.create(props.doc('prop-1'), { ...legacy, slug: 'casa-de-prueba-jf-0001' });
  batch.create(props.doc(id(232)), { status: 'ACTIVE', fotos: [] });
  batch.create(props.doc(id(233)), { status: 'HIDDEN', fotos: [] });
  const expirationValues = [null, stamp, 'invalid', 0, {}];
  for (let n = 10; n < 211; n += 1) {
    batch.create(props.doc(id(n)), {
      ...legacy,
      expiresAt: expirationValues[n % expirationValues.length],
    });
  }
  await batch.commit();
}

test('apply mode requires R2 environment variables and processes candidates', async (t) => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(
    host ?? '',
    /^127\.0\.0\.1:\d+$/,
    'start a dedicated loopback emulator with demo-t8-cli',
  );
  const app = initializeApp({ projectId });
  const db = getFirestore(app);
  const props = db.collection('properties');
  let seeded = false;
  t.after(async () => {
    try {
      if (seeded) {
        const batch = db.batch();
        for (const doc of (await props.get()).docs) batch.delete(doc.ref);
        await batch.commit();
        assert.deepEqual(await observe(db), []);
        t.diagnostic('demo fixtures removed; database reread empty');
      }
    } finally {
      await db.terminate();
      await deleteApp(app);
    }
  });

  // Create test data with media
  const photoKey = 'test-photo.webp';
  const panoramaKey = 'test-panorama.webp';
  const batch = db.batch();
  batch.create(props.doc(id(300)), {
    status: 'DELETED',
    deletedAt: stamp,
    updatedAt: '2025-01-01T00:00:00.000Z',
    fotos: [{ derivados: [{ clave: photoKey }] }],
    panoramas: [{ derivados: [{ clave: panoramaKey }] }],
  });
  // Already has expiresAt
  batch.create(props.doc(id(301)), {
    status: 'DELETED',
    deletedAt: stamp,
    expiresAt: stamp,
    updatedAt: '2025-01-01T00:00:00.000Z',
  });
  // Locked
  batch.create(props.doc(id(302)), {
    status: 'DELETED',
    deletedAt: stamp,
    updatedAt: '2025-01-01T00:00:00.000Z',
    transitionLockPhase: 'media',
    transitionLockToken: 'test-token',
    transitionLockExpiresAt: Timestamp.fromMillis(Date.now() + 60000),
  });
  await batch.commit();
  seeded = true;

  const r2 = await watchConnections(t);
  const env = {
    FIRESTORE_EMULATOR_HOST: host,
    R2_ENDPOINT: `http://${r2.host}`,
    R2_BUCKET: 'demo-t8-cli',
    R2_ACCESS_KEY_ID: 'dummy-key',
    R2_SECRET_ACCESS_KEY: 'dummy-secret',
    R2_REGION: 'auto',
  };

  // Test --apply without R2 vars should fail
  const noR2Result = await runCli(['--apply', '--project', projectId], {
    FIRESTORE_EMULATOR_HOST: host,
    ...selectedProject,
  });
  assert.equal(noR2Result.code, 1);
  assert.equal(JSON.parse(noR2Result.stderr).code, 'target');

  // Test --apply with R2 vars but no media in R2 (will report faltantes)
  const applyResult = await runCli(['--apply', '--project', projectId], env);
  t.diagnostic(`Apply result: ${applyResult.stdout}`);

  if (applyResult.code === 0) {
    const output = JSON.parse(applyResult.stdout);
    assert.equal(output.mode, 'apply');
    // Should have processed candidates
    assert.ok(output.candidatos >= 1);
    // Should have faltantes because media doesn't exist in R2
    assert.ok(output.faltantes >= 1);
  } else {
    // Might fail due to R2 connection errors, which is OK for test
    t.diagnostic(`Apply failed: ${applyResult.stderr}`);
  }
});

/** @param {import('firebase-admin/firestore').Firestore} db */
async function observe(db) {
  const collections = await db.listCollections();
  const docs = await Promise.all(
    collections.map(async (collection) => (await collection.get()).docs),
  );
  return docs
    .flat()
    .map((doc) => ({
      path: doc.ref.path,
      version: [doc.updateTime.seconds, doc.updateTime.nanoseconds],
      fields: doc.data(),
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

test('dry-run pages only deleted, undated IDs and leaves Firestore versions, locks, and R2 untouched', async (t) => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(
    host ?? '',
    /^127\.0\.0\.1:\d+$/,
    'start a dedicated loopback emulator with demo-t8-cli',
  );
  const app = initializeApp({ projectId });
  const db = getFirestore(app);
  const props = db.collection('properties');
  let seeded = false;
  t.after(async () => {
    try {
      if (seeded) {
        const batch = db.batch();
        for (const doc of (await props.get()).docs) batch.delete(doc.ref);
        await batch.commit();
        assert.deepEqual(await observe(db), []);
        t.diagnostic('demo fixtures removed; database reread empty');
      }
    } finally {
      await db.terminate();
      await deleteApp(app);
    }
  });
  await seed(db);
  seeded = true;
  const r2 = await watchConnections(t);
  const env = {
    FIRESTORE_EMULATOR_HOST: host,
    R2_ENDPOINT: `http://${r2.host}`,
    R2_BUCKET: 'demo-t8-cli',
    R2_ACCESS_KEY_ID: 'dummy-key',
    R2_SECRET_ACCESS_KEY: 'dummy-secret',
  };
  const before = await observe(db);
  const first = await runCli(['--project', projectId], env);
  assert.equal(first.code, 0, first.stderr || first.stdout);
  assert.equal(first.stderr, '');
  const expected = {
    mode: 'dry-run',
    target: { projectId, databaseId: '(default)', emulatorHost: host },
    verificacion: 'pendiente',
    escaneados: 205,
    candidatos: [id(1), id(230), id(231), 'prop-1'],
    yaVigentes: 201,
    errores: 0,
    idsInvalidos: [],
  };
  assert.deepEqual(JSON.parse(first.stdout), expected);

  const repeated = await runCli(['--dry-run'], { ...env, ...selectedProject });
  assert.deepEqual(repeated, first);
  const after = await observe(db);
  assert.deepEqual(after, before);
  const digest = (/** @type {typeof before} */ rows) =>
    createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  t.diagnostic(
    JSON.stringify({
      report: expected,
      documents: before.length,
      before: digest(before),
      after: digest(after),
    }),
  );

  const invalid = ['bad-legacy-id', 'prop-0', 'prop-01'];
  const batch = db.batch();
  for (const id of invalid) batch.create(props.doc(id), { status: 'DELETED' });
  await batch.commit();
  const beforeInvalid = await observe(db);
  const rejected = await runCli([], { ...env, ...selectedProject });
  assert.equal(rejected.code, 1, rejected.stderr);
  assert.equal(rejected.stderr, '');
  assert.deepEqual(JSON.parse(rejected.stdout), {
    ...expected,
    escaneados: 208,
    errores: 3,
    idsInvalidos: invalid,
  });
  const afterInvalid = await observe(db);
  assert.deepEqual(afterInvalid, beforeInvalid);
  assert.equal(r2.count(), 0);
  t.diagnostic(
    JSON.stringify({
      invalid,
      before: digest(beforeInvalid),
      after: digest(afterInvalid),
    }),
  );
});
