import console from 'node:console';
import process from 'node:process';
import { URL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import {
  GetBucketLifecycleConfigurationCommand,
  PutBucketLifecycleConfigurationCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import policy from '../infra/r2/lifecycle.json' with { type: 'json' };

const ARCHIVE_RULE = 'expire-softdeleted';
const SKIP_OPTION = '--skip-softdeleted';

function requiredEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim() || value !== value.trim()) {
    throw new Error(`Variable requerida o inválida: ${name}`);
  }
  return value;
}

function readTarget() {
  const endpoint = URL.parse(requiredEnv('R2_ENDPOINT'));
  if (
    !endpoint ||
    !['http:', 'https:'].includes(endpoint.protocol) ||
    endpoint.href !== `${endpoint.origin}/`
  ) {
    throw new Error('R2_ENDPOINT debe ser un origen HTTP(S) sin ruta ni credenciales');
  }
  const bucket = requiredEnv('R2_BUCKET');
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new Error('R2_BUCKET no es un nombre de bucket válido');
  }
  return {
    endpoint: endpoint.origin,
    bucket,
    region: process.env.R2_REGION === undefined ? 'auto' : requiredEnv('R2_REGION'),
    credentials: {
      accessKeyId: requiredEnv('R2_ACCESS_KEY_ID'),
      secretAccessKey: requiredEnv('R2_SECRET_ACCESS_KEY'),
    },
  };
}

function normalizeRule(rule) {
  const { Prefix, ...rest } = rule;
  return Prefix !== undefined && rule.Filter === undefined ? { ...rest, Filter: { Prefix } } : rule;
}

function sameRules(expected, actual) {
  if (expected.length !== actual.length) return false;
  const remaining = actual.map(normalizeRule);
  return expected.every((rule) => {
    const normalized = normalizeRule(rule);
    const index = remaining.findIndex((candidate) => isDeepStrictEqual(normalized, candidate));
    if (index === -1) return false;
    remaining.splice(index, 1);
    return true;
  });
}

function unrelatedRules(current) {
  return current.filter((rule) => {
    const managed = policy.Rules.find(({ ID }) => ID === rule.ID);
    if (managed) {
      // Solo reemplazar el plazo y estado de una regla que conserva su alcance y acción.
      const { Status, Expiration, ...scope } = normalizeRule(rule);
      const { Days, ...otherExpiration } = Expiration ?? {};
      if (
        ['Enabled', 'Disabled'].includes(Status) &&
        Number.isInteger(Days) &&
        isDeepStrictEqual(otherExpiration, {}) &&
        isDeepStrictEqual(scope, { ID: managed.ID, Filter: managed.Filter })
      ) {
        return false;
      }
    } else {
      const prefix = rule.Filter?.And?.Prefix ?? rule.Filter?.Prefix ?? rule.Prefix ?? '';
      const overlaps = policy.Rules.some(
        ({ Filter }) => Filter.Prefix.startsWith(prefix) || prefix.startsWith(Filter.Prefix),
      );
      if (
        rule.Status === 'Disabled' ||
        !overlaps ||
        (!rule.Expiration && !rule.NoncurrentVersionExpiration)
      ) {
        return true;
      }
    }
    throw new Error(
      `Regla en conflicto (${rule.ID ?? 'sin ID'}); revisar la política antes de aplicar`,
    );
  });
}

async function readPolicy(client, bucket) {
  try {
    const { Rules, TransitionDefaultMinimumObjectSize } = await client.send(
      new GetBucketLifecycleConfigurationCommand({ Bucket: bucket }),
      { abortSignal: globalThis.AbortSignal.timeout(5000) },
    );
    if (!Array.isArray(Rules)) throw new Error('La lectura no devolvió reglas de lifecycle');
    return { Rules, TransitionDefaultMinimumObjectSize };
  } catch (error) {
    if (
      error instanceof S3ServiceException &&
      error.name === 'NoSuchLifecycleConfiguration' &&
      error.$metadata.httpStatusCode === 404
    ) {
      return { Rules: [], TransitionDefaultMinimumObjectSize: undefined };
    }
    throw error;
  }
}

async function main(args) {
  if (args.length !== 0 && !(args.length === 1 && args[0] === SKIP_OPTION)) {
    throw new Error(`Uso: npm run r2:lifecycle -- [${SKIP_OPTION}]`);
  }
  const { bucket, ...target } = readTarget();
  const managed = policy.Rules.filter(({ ID }) => args.length === 0 || ID !== ARCHIVE_RULE);
  const client = new S3Client({ ...target, forcePathStyle: true, maxAttempts: 1 });

  try {
    // El PUT reemplaza la política del bucket: ejecutar sin otros escritores del lifecycle.
    const current = await readPolicy(client, bucket);
    const Rules = [...unrelatedRules(current.Rules), ...managed];
    const { TransitionDefaultMinimumObjectSize } = current;
    if (!sameRules(Rules, current.Rules)) {
      await client.send(
        new PutBucketLifecycleConfigurationCommand({
          Bucket: bucket,
          LifecycleConfiguration: { Rules },
          TransitionDefaultMinimumObjectSize,
        }),
        { abortSignal: globalThis.AbortSignal.timeout(5000) },
      );
      const readback = await readPolicy(client, bucket);
      if (
        !sameRules(Rules, readback.Rules) ||
        (TransitionDefaultMinimumObjectSize !== undefined &&
          TransitionDefaultMinimumObjectSize !== readback.TransitionDefaultMinimumObjectSize)
      ) {
        throw new Error('La política releída no coincide con la solicitada; revisar el bucket');
      }
    }
    console.log(`Lifecycle verificado en ${bucket}: ${managed.map(({ ID }) => ID).join(', ')}`);
  } finally {
    client.destroy();
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(`r2:lifecycle: ${error instanceof Error ? error.message : 'Error desconocido'}`);
  process.exitCode = 1;
}
