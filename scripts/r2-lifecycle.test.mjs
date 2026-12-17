import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import process from 'node:process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bucket = 't7-disposable-fixture';
const script = fileURLToPath(import.meta.resolve('./r2-lifecycle.mjs'));
/** @typedef {[id: string, prefix: string, days: number]} Expiry */
/** @type {Expiry} */
const pending = ['expire-pending', 'pending/', 1];
/** @type {Expiry} */
const archive = ['expire-softdeleted', 'softdeleted/', 31];
/** @type {Expiry} */
const logs = ['expire-logs', 'logs/', 90];

function xmlRule([id, prefix, days]) {
  return `<Rule><ID>${id}</ID><Status>Enabled</Status><Filter><Prefix>${prefix}</Prefix></Filter><Expiration><Days>${days}</Days></Expiration></Rule>`;
}

function xmlPolicy(rules) {
  return `<LifecycleConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${rules.map(xmlRule).join('')}</LifecycleConfiguration>`;
}

function expirationRules(xml) {
  return [...xml.matchAll(/<Rule>(.*?)<\/Rule>/gs)].map(([, rule]) => [
    /<ID>([^<]+)<\/ID>/.exec(rule)?.[1],
    /<Prefix>([^<]+)<\/Prefix>/.exec(rule)?.[1],
    Number(/<Days>(\d+)<\/Days>/.exec(rule)?.[1]),
    /<Status>([^<]+)<\/Status>/.exec(rule)?.[1],
  ]);
}

/** @param {import('node:test').TestContext} t
 * @param {{ initial?: Expiry[], behavior?: 'hang' | 'denied' | 'stale' }} [options]
 */
async function fixture(t, { initial, behavior } = {}) {
  let policy = initial && xmlPolicy(initial);
  const methods = [];
  const writes = [];
  const server = createServer(async (req, res) => {
    methods.push(req.method);
    if (
      req.socket.remoteAddress !== '127.0.0.1' ||
      req.url !== `/${bucket}/?lifecycle=` ||
      !req.headers.authorization?.includes('Credential=dummy-key/')
    ) {
      res.writeHead(400).end('unexpected request');
      return;
    }
    if (behavior === 'hang') return;
    if (behavior === 'denied') {
      res.writeHead(403, { 'Content-Type': 'application/xml' });
      res.end('<Error><Code>AccessDenied</Code><Message>Access denied</Message></Error>');
      return;
    }
    if (req.method === 'PUT') {
      req.setEncoding('utf8');
      let xml = '';
      for await (const chunk of req) xml += chunk;
      writes.push(xml);
      if (behavior !== 'stale') policy = xml;
      res.writeHead(200).end();
    } else if (req.method === 'GET' && policy) {
      res.writeHead(200, { 'Content-Type': 'application/xml' }).end(policy);
    } else {
      res.writeHead(404, { 'Content-Type': 'application/xml' });
      res.end('<Error><Code>NoSuchLifecycleConfiguration</Code></Error>');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const endpoint = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
    t.diagnostic(
      `closed ${endpoint}; methods=${JSON.stringify(methods)}; PUT XML=${JSON.stringify(writes)}`,
    );
  });
  return { methods, writes, endpoint };
}

function runCli(endpoint, args, overrides = {}) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [script, ...args],
      {
        timeout: 8000,
        env: {
          R2_ENDPOINT: endpoint,
          R2_BUCKET: bucket,
          R2_ACCESS_KEY_ID: 'dummy-key',
          R2_SECRET_ACCESS_KEY: 'dummy-secret',
          ...overrides,
        },
      },
      (error, stdout, stderr) =>
        resolve({ code: error ? error.code : 0, signal: error?.signal, stdout, stderr }),
    );
  });
}

for (const scenario of [
  {
    name: 'default installs both expirations on an unconfigured bucket',
    args: [],
    rules: [pending, archive],
  },
  {
    name: 'pre-D14 installs pending only on an unconfigured bucket',
    args: ['--skip-softdeleted'],
    rules: [pending],
  },
  {
    name: 'pre-D14 removes owned archive expiry while preserving unrelated policy',
    args: ['--skip-softdeleted'],
    initial: [archive, logs],
    rules: [logs, pending],
  },
]) {
  test(scenario.name, async (t) => {
    const { endpoint, methods, writes } = await fixture(t, scenario);
    const result = await runCli(endpoint, scenario.args);
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(methods, ['GET', 'PUT', 'GET']);
    assert.doesNotMatch(writes[0], /derivados\//);
    assert.deepEqual(
      expirationRules(writes[0]),
      scenario.rules.map((rule) => [...rule, 'Enabled']),
    );
  });
}

test('an already verified policy needs no PUT', async (t) => {
  const { endpoint, methods } = await fixture(t, { initial: [archive, pending] });
  const result = await runCli(endpoint, []);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(methods, ['GET']);
});

test('an overlapping foreign archive expiry blocks the pre-D14 PUT', async (t) => {
  const { endpoint, methods } = await fixture(t, {
    initial: [['foreign-rule', 'softdeleted/foto/', 2]],
  });
  const result = await runCli(endpoint, ['--skip-softdeleted']);
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /foreign-rule/);
  assert.deepEqual(methods, ['GET']);
});

test('a 200 PUT followed by stale readback fails without success output', async (t) => {
  const { endpoint, methods } = await fixture(t, { initial: [pending], behavior: 'stale' });
  const result = await runCli(endpoint, []);
  assert.equal(result.code, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /no coincide/);
  assert.deepEqual(methods, ['GET', 'PUT', 'GET']);
});

test('a denied lifecycle read does not authorize replacement', async (t) => {
  const { endpoint, methods } = await fixture(t, { behavior: 'denied' });
  const result = await runCli(endpoint, []);
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /Access denied/);
  assert.deepEqual(methods, ['GET']);
});

test('empty options, unknown options and missing config make no S3 requests', async (t) => {
  const { endpoint, methods } = await fixture(t);
  const badInputs = [
    { args: [''] },
    { args: ['--skip-softdeleted=false'] },
    { args: ['--skip-softdeleted', '--skip-softdeleted'] },
    { args: ['--skip-softdeletd'] },
    { args: [], overrides: { R2_ENDPOINT: '' } },
    { args: [], overrides: { R2_ENDPOINT: `${endpoint}/not-an-origin` } },
    { args: [], overrides: { R2_REGION: ' ' } },
    { args: [], overrides: { R2_SECRET_ACCESS_KEY: '' } },
  ];
  for (const { args, overrides } of badInputs) {
    const result = await runCli(endpoint, args, overrides);
    t.diagnostic(JSON.stringify({ args, overrides, result }));
    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stdout, '');
  }
  assert.deepEqual(methods, []);
});

test('a stalled GET aborts before a write without needing a child kill', async (t) => {
  const { endpoint, methods } = await fixture(t, { behavior: 'hang' });
  const result = await runCli(endpoint, []);
  assert.equal(result.code, 1, result.stderr);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /abort|timeout/i);
  assert.deepEqual(methods, ['GET']);
});
