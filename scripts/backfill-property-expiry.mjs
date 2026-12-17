import console from 'node:console';
import process from 'node:process';
import { URL } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import {
  S3Client,
  HeadObjectCommand,
  CopyObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import crypto from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, FieldPath, Timestamp, FieldValue } from 'firebase-admin/firestore';

// --- Configuration and Constants ---
const usage = 'Uso: node scripts/backfill-property-expiry.mjs [--project ID] [--dry-run | --apply]';
const projectEnv = 'NEXT_PUBLIC_FIREBASE_PROJECT_ID';
const projectIdSchema = z.string().regex(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/);
const propertyIdSchema = z.uuidv4();
// El seed de catálogo persiste `prop-${idx + 1}` como ID, no como slug.
const catalogSeedId = /^prop-[1-9][0-9]*$/;
const pageSize = 200;

// Media prefixes
const PREFIX_DERIVADOS = 'derivados/';
const PREFIX_SOFTDELETED = 'softdeleted/';
const RETENCION_DIAS = 30;
const RETENCION_MS = RETENCION_DIAS * 24 * 60 * 60 * 1000;
const LEASE_MS = 10 * 60 * 1000; // 10 minutes for lock lease

// --- Error Handling ---
class CliError extends Error {
  /** @param {'usage' | 'target' | 'apply-unavailable'} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// --- Helper Functions ---

/** @param {string[]} args */
function readOptions(args) {
  try {
    const { values, tokens } = parseArgs({
      args,
      options: {
        project: { type: 'string' },
        'dry-run': { type: 'boolean' },
        apply: { type: 'boolean' },
      },
      tokens: true,
    });
    const seen = new Set();
    for (const token of tokens) {
      if (token.kind !== 'option' || seen.has(token.name)) throw new CliError('usage', usage);
      seen.add(token.name);
    }
    if (values.apply && values['dry-run']) throw new CliError('usage', usage);
    return { project: values.project, mode: values.apply ? 'apply' : 'dry-run' };
  } catch (error) {
    if (error instanceof TypeError) throw new CliError('usage', usage);
    throw error;
  }
}

/** @param {string | undefined} project @param {NodeJS.ProcessEnv} env */
function readTarget(project, env) {
  const selected = projectIdSchema.safeParse(project ?? env[projectEnv]);
  if (!selected.success) {
    throw new CliError('target', `Especificar un ID válido con --project o ${projectEnv}`);
  }
  const projectId = selected.data;
  const hints = [projectEnv, 'GCLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT'];
  for (const name of hints) {
    if (env[name] !== undefined && env[name] !== projectId) {
      throw new CliError('target', `El proyecto seleccionado no coincide con ${name}`);
    }
  }
  const emulatorHost = env.FIRESTORE_EMULATOR_HOST;
  if (emulatorHost !== undefined) {
    const port = Number(/^(?:[a-z0-9.-]+|\[[a-f0-9:]+\]):(\d{1,5})$/i.exec(emulatorHost)?.[1]);
    if (!(port > 0 && port <= 65535 && URL.canParse(`http://${emulatorHost}`))) {
      throw new CliError('target', 'FIRESTORE_EMULATOR_HOST debe ser host:puerto');
    }
  } else if (projectId.startsWith('demo-')) {
    throw new CliError('target', 'Un proyecto demo requiere FIRESTORE_EMULATOR_HOST');
  }
  return { projectId, databaseId: '(default)', emulatorHost: emulatorHost ?? null };
}

/** @param {NodeJS.ProcessEnv} env */
function readR2Target(env) {
  const endpoint = env.R2_ENDPOINT;
  if (!endpoint || !URL.canParse(endpoint)) {
    throw new CliError('target', 'R2_ENDPOINT debe ser una URL HTTP(S) válida');
  }
  const url = new URL(endpoint);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new CliError('target', 'R2_ENDPOINT debe ser un origen HTTP(S) sin ruta ni credenciales');
  }

  const bucket = env.R2_BUCKET;
  if (!bucket || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new CliError('target', 'R2_BUCKET no es un nombre de bucket válido');
  }

  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) {
    throw new CliError(
      'target',
      'R2_ACCESS_KEY_ID y R2_SECRET_ACCESS_KEY son requeridos para --apply',
    );
  }

  return {
    endpoint: url.origin,
    bucket,
    region: env.R2_REGION === undefined ? 'auto' : env.R2_REGION,
    credentials: { accessKeyId, secretAccessKey },
  };
}

/** @param {import('@aws-sdk/client-s3').S3Client} client @param {string} bucket @param {string} key */
async function headIfExists(client, bucket, key) {
  try {
    const command = new HeadObjectCommand({ Bucket: bucket, Key: key });
    const response = await client.send(command);
    return { exists: true, lastModified: response.LastModified, size: response.ContentLength };
  } catch (error) {
    if (error.name === 'NotFound' || error.name === 'NoSuchKey') {
      return { exists: false };
    }
    throw error;
  }
}

/** @param {import('@aws-sdk/client-s3').S3Client} client @param {string} bucket @param {string} source @param {string} target */
async function copyIfExists(client, bucket, source, target) {
  const head = await headIfExists(client, bucket, source);
  if (!head.exists) {
    return { copied: false, reason: 'source-not-found' };
  }
  try {
    const command = new CopyObjectCommand({
      Bucket: bucket,
      CopySource: `${bucket}/${source}`,
      Key: target,
    });
    await client.send(command);
    return { copied: true };
  } catch (error) {
    return { copied: false, reason: error.name };
  }
}

/** @param {import('@aws-sdk/client-s3').S3Client} client @param {string} bucket @param {string} key */
async function deleteIfExists(client, bucket, key) {
  try {
    const command = new DeleteObjectCommand({ Bucket: bucket, Key: key });
    await client.send(command);
    return { deleted: true };
  } catch (error) {
    if (error.name === 'NotFound' || error.name === 'NoSuchKey') {
      return { deleted: false, reason: 'not-found' };
    }
    return { deleted: false, reason: error.name };
  }
}

/** @param {import('@aws-sdk/client-s3').S3Client} client @param {string} bucket @param {string[]} keys @param {string} recurso */
async function limpiarOriginales(client, bucket, keys, recurso) {
  const resultados = [];
  for (const clave of keys) {
    const sourceKey = `${PREFIX_DERIVADOS}${recurso}/${clave}`;
    const result = await deleteIfExists(client, bucket, sourceKey);
    resultados.push({ clave, eliminado: result.deleted, motivo: result.reason });
  }
  return resultados;
}

/** @param {import('firebase-admin/firestore').Query} query */
async function scanCandidates(query) {
  const candidatos = [];
  const idsInvalidos = [];
  let escaneados = 0;
  let yaVigentes = 0;
  const base = query.limit(pageSize);
  let page = base;
  for (;;) {
    const { docs } = await page.get();
    for (const doc of docs) {
      escaneados += 1;
      if (Object.hasOwn(doc.data(), 'expiresAt')) yaVigentes += 1;
      else if (propertyIdSchema.safeParse(doc.id).success || catalogSeedId.test(doc.id)) {
        candidatos.push(doc.id);
      } else idsInvalidos.push(doc.id);
    }
    const last = docs.at(-1);
    if (docs.length < pageSize || !last) break;
    page = base.startAfter(last.id);
  }
  // La consulta no valida medios, fechas ni locks. Solo entrega IDs para releer.
  return { escaneados, candidatos, yaVigentes, errores: idsInvalidos.length, idsInvalidos };
}

/** Extract media keys from property data */
function extraerClavesMedia(data) {
  const claves = { foto: [], panorama: [] };

  // Extract photo keys
  if (Array.isArray(data.fotos)) {
    for (const foto of data.fotos) {
      if (foto && Array.isArray(foto.derivados)) {
        for (const derivado of foto.derivados) {
          if (derivado && typeof derivado.clave === 'string' && derivado.clave) {
            claves.foto.push(derivado.clave);
          }
        }
      }
    }
  }

  // Extract panorama keys
  if (Array.isArray(data.panoramas)) {
    for (const panorama of data.panoramas) {
      if (panorama && Array.isArray(panorama.derivados)) {
        for (const derivado of panorama.derivados) {
          if (derivado && typeof derivado.clave === 'string' && derivado.clave) {
            claves.panorama.push(derivado.clave);
          }
        }
      }
    }
  }

  return claves;
}

/** Check if lock is occupied */
function lockOcupado(data, ahora) {
  const {
    transitionLockPhase: phase,
    transitionLockToken: token,
    transitionLockExpiresAt: vence,
  } = data;
  if (phase === undefined && token === undefined && vence === undefined) return false;
  return !(phase === 'acquired' && vence instanceof Timestamp && vence.toMillis() <= ahora);
}

/** Normalize deletedAt timestamp */
function normalizarDeletedAt(data, ahora) {
  if (data.deletedAt instanceof Timestamp) return data.deletedAt;
  if (typeof data.deletedAt === 'string') {
    const ms = Date.parse(data.deletedAt);
    if (Number.isFinite(ms)) return Timestamp.fromMillis(ms);
  }
  return Timestamp.fromMillis(ahora);
}

/** Process a single candidate in apply mode */
async function procesarCandidato(db, s3Client, bucket, id, ahora) {
  const ref = db.collection('properties').doc(id);

  // Transaction 1: Acquire lock and check eligibility
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        return { estado: 'cambiados', motivo: 'documento-eliminado' };
      }

      const data = snap.data();

      // Check if still DELETED
      if (data.status !== 'DELETED') {
        return { estado: 'cambiados', motivo: 'estado-cambiado' };
      }

      // Check if already has expiresAt
      if (data.expiresAt instanceof Timestamp) {
        return { estado: 'yaVigentes', motivo: 'ya-tiene-expiracion' };
      }

      // Check if lock is occupied
      if (lockOcupado(data, ahora)) {
        return { estado: 'ocupados', motivo: 'lock-ocupado' };
      }

      // Acquire lock
      const lockToken = crypto.randomUUID();
      const lockExpiresAt = Timestamp.fromMillis(ahora + LEASE_MS);
      tx.update(ref, {
        transitionLockToken: lockToken,
        transitionLockExpiresAt: lockExpiresAt,
        transitionLockPhase: 'acquired',
      });

      return { estado: 'lock-adquirido', lockToken, data };
    });
  } catch (error) {
    if (error.code === 10) {
      // ABORTED - transaction conflict
      return { estado: 'ocupados', motivo: 'transaccion-conflicto' };
    }
    throw error;
  }
}

/** Archive derivatives for a candidate */
async function archivarDerivados(s3Client, bucket, claves, recurso) {
  const faltantes = [];

  for (const clave of claves) {
    const sourceKey = `${PREFIX_DERIVADOS}${recurso}/${clave}`;
    const targetKey = `${PREFIX_SOFTDELETED}${recurso}/${clave}`;

    // Check if source exists in derivados/
    const headSource = await headIfExists(s3Client, bucket, sourceKey);
    if (headSource.exists) {
      // Copy from derivados/ to softdeleted/
      const copyResult = await copyIfExists(s3Client, bucket, sourceKey, targetKey);
      if (!copyResult.copied) {
        faltantes.push({ clave, motivo: 'error-copia', detalle: copyResult.reason });
      }
      continue;
    }

    // Check if already exists in softdeleted/
    const headTarget = await headIfExists(s3Client, bucket, targetKey);
    if (headTarget.exists) {
      faltantes.push({ clave, motivo: 'sin-fuente-verificable' });
    } else {
      faltantes.push({ clave, motivo: 'ausente' });
    }
  }

  return { faltantes };
}

/** Process media phase and set expiry */
async function procesarMediaYExpiracion(db, s3Client, bucket, id, lockToken, data, ahora) {
  const ref = db.collection('properties').doc(id);

  // Enter media phase
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error('Documento eliminado');

      const current = snap.data();
      if (current.transitionLockToken !== lockToken) throw new Error('Token inválido');
      if (current.transitionLockPhase !== 'media') {
        tx.update(ref, { transitionLockPhase: 'media' });
      }
    });
  } catch (error) {
    return { estado: 'error-media-phase', error: error.message };
  }

  // Archive derivatives
  const resultados = {
    foto: await archivarDerivados(s3Client, bucket, extraerClavesMedia(data).foto, 'foto'),
    panorama: await archivarDerivados(
      s3Client,
      bucket,
      extraerClavesMedia(data).panorama,
      'panorama',
    ),
  };

  const todosFaltantes = [...resultados.foto.faltantes, ...resultados.panorama.faltantes];

  // If any missing derivatives, don't set expiry and release lock
  if (todosFaltantes.length > 0) {
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) {
          return { estado: 'cambiados', motivo: 'documento-eliminado-durante-proceso' };
        }

        const current = snap.data();
        if (current.status !== 'DELETED') {
          return { estado: 'cambiados', motivo: 'estado-cambiado-durante-proceso' };
        }

        if (current.transitionLockToken !== lockToken) {
          return { estado: 'ocupados', motivo: 'token-cambiado' };
        }

        // Release lock without setting expiry
        tx.update(ref, {
          transitionLockToken: FieldValue.delete(),
          transitionLockExpiresAt: FieldValue.delete(),
          transitionLockPhase: FieldValue.delete(),
        });
      });
    } catch (error) {
      // Log but continue
      console.error(`Error liberando lock para ${id} (faltantes):`, error.message);
    }
    return { estado: 'faltantes', faltantes: todosFaltantes };
  }

  // All derivatives archived, set expiry
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        return { estado: 'cambiados', motivo: 'documento-eliminado-durante-proceso' };
      }

      const current = snap.data();
      if (current.status !== 'DELETED') {
        return { estado: 'cambiados', motivo: 'estado-cambiado-durante-proceso' };
      }

      if (current.transitionLockToken !== lockToken) {
        return { estado: 'ocupados', motivo: 'token-cambiado' };
      }

      const deletedAt = normalizarDeletedAt(current, ahora);
      const expiresAt = new Timestamp(
        deletedAt.seconds + RETENCION_MS / 1000,
        deletedAt.nanoseconds,
      );

      tx.update(ref, {
        deletedAt,
        expiresAt,
        updatedAt: new Date(ahora).toISOString(),
        transitionLockToken: FieldValue.delete(),
        transitionLockExpiresAt: FieldValue.delete(),
        transitionLockPhase: FieldValue.delete(),
      });

      return { estado: 'actualizados', deletedAt, expiresAt };
    });
  } catch (error) {
    return { estado: 'error-transaccion', error: error.message };
  }
}

/** Clean originals after successful expiry setting */
async function main(args) {
  const { project, mode } = readOptions(args);
  const target = readTarget(project, process.env);
  const r2Target = mode === 'apply' ? readR2Target(process.env) : null;

  const app = initializeApp({ projectId: target.projectId });
  const db = getFirestore(app, target.databaseId);

  try {
    const query = db
      .collection('properties')
      .where('status', '==', 'DELETED')
      .select('expiresAt')
      .orderBy(FieldPath.documentId());

    const scanResult = await scanCandidates(query);

    if (mode === 'dry-run') {
      console.log(JSON.stringify({ mode, target, verificacion: 'pendiente', ...scanResult }));
      if (scanResult.errores) process.exitCode = 1;
      return;
    }

    // Apply mode
    const s3Client = new S3Client({
      ...r2Target,
      forcePathStyle: true,
      maxAttempts: 1,
    });

    const ahora = Date.now();
    const resultados = {
      escaneados: scanResult.escaneados,
      candidatos: scanResult.candidatos.length,
      archivados: 0,
      actualizados: 0,
      faltantes: 0,
      yaVigentes: scanResult.yaVigentes,
      cambiados: 0,
      ocupados: 0,
      errores: 0,
      detalles: {
        actualizados: [],
        faltantes: [],
        cambiados: [],
        ocupados: [],
        errores: [],
      },
    };

    // Process candidates serially
    for (const id of scanResult.candidatos) {
      try {
        // Step 1: Acquire lock and check eligibility
        const lockResult = await procesarCandidato(db, s3Client, r2Target.bucket, id, ahora);

        if (lockResult.estado === 'cambiados') {
          resultados.cambiados++;
          resultados.detalles.cambiados.push({ id, motivo: lockResult.motivo });
          continue;
        }

        if (lockResult.estado === 'yaVigentes') {
          resultados.yaVigentes++;
          continue;
        }

        if (lockResult.estado === 'ocupados') {
          resultados.ocupados++;
          resultados.detalles.ocupados.push({ id, motivo: lockResult.motivo });
          continue;
        }

        if (lockResult.estado !== 'lock-adquirido') {
          resultados.errores++;
          resultados.detalles.errores.push({ id, estado: lockResult.estado });
          continue;
        }

        // Step 2: Process media and set expiry
        const { lockToken, data } = lockResult;
        const mediaResult = await procesarMediaYExpiracion(
          db,
          s3Client,
          r2Target.bucket,
          id,
          lockToken,
          data,
          ahora,
        );

        if (mediaResult.estado === 'actualizados') {
          resultados.actualizados++;
          resultados.archivados++;
          resultados.detalles.actualizados.push({
            id,
            deletedAt: mediaResult.deletedAt?.toDate().toISOString(),
            expiresAt: mediaResult.expiresAt?.toDate().toISOString(),
          });

          // Step 3: Clean originals (best effort)
          const claves = extraerClavesMedia(data);
          try {
            await Promise.all([
              limpiarOriginales(s3Client, r2Target.bucket, claves.foto, 'foto'),
              limpiarOriginales(s3Client, r2Target.bucket, claves.panorama, 'panorama'),
            ]);
          } catch (cleanError) {
            // Log but don't fail
            console.error(`Error limpiando originales para ${id}:`, cleanError.message);
          }
        } else if (mediaResult.estado === 'faltantes') {
          resultados.faltantes++;
          resultados.detalles.faltantes.push({
            id,
            faltantes: mediaResult.faltantes,
          });
        } else {
          resultados.errores++;
          resultados.detalles.errores.push({
            id,
            estado: mediaResult.estado,
            error: mediaResult.error,
          });
        }
      } catch (error) {
        resultados.errores++;
        resultados.detalles.errores.push({ id, error: error.message });
      }
    }

    console.log(JSON.stringify({ mode, target, ...resultados }));
    if (resultados.errores > 0 || resultados.faltantes > 0) {
      process.exitCode = 1;
    }
  } finally {
    await db.terminate();
    await deleteApp(app);
  }
}

// --- Script Execution ---
(async () => {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(
      JSON.stringify({
        code: error instanceof CliError ? error.code : 'scan-failed',
        message: error instanceof Error ? error.message : 'Error desconocido',
      }),
    );
    process.exitCode = 1;
  }
})();
