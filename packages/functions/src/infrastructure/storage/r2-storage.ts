// R2 storage port (4.4)
// Puerto mínimo de almacenamiento sobre R2. Sin endpoints HTTP todavía:
// eso es US1.8/1.9 (MT2.1).

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PutObjectCommandInput } from '@aws-sdk/client-s3';
import { clienteDeTransicion, r2Client } from './r2-client';
import { RechazoDefinitivoMedia } from '../../application/ports/media-storage';
import { config } from '../config/server-config';
import type { ServerConfig } from '../config/server-config';

const DEFAULT_EXPIRES_IN = 900; // 15 minutos en segundos

function requireR2Config(): ServerConfig['r2'] {
  return config.r2;
}

function requireR2Client(): S3Client {
  return r2Client;
}

export interface PresignPutResult {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly expiresIn: number;
}

export interface HeadObjectResult {
  readonly contentType: string | undefined;
  readonly contentLength: number | undefined;
  readonly lastModified: Date | undefined;
}

export interface GetRangeResult {
  readonly body: ReadableStream<Uint8Array> | NodeJS.ReadableStream;
  readonly contentType: string | undefined;
  readonly contentLength: number | undefined;
}

/**
 * Genera una URL presignada para subir un objeto a R2 (PUT).
 * Devuelve también los headers que el cliente debe enviar en la PUT.
 */
export async function presignPut(
  key: string,
  contentType: string,
  expiresIn: number = DEFAULT_EXPIRES_IN,
): Promise<PresignPutResult> {
  const cfg = requireR2Config();
  const client = requireR2Client();
  const command = new PutObjectCommand({
    Bucket: cfg.bucket,
    Key: key,
    ContentType: contentType,
  });

  const url = await getSignedUrl(client, command, { expiresIn });

  return {
    url,
    headers: {
      'Content-Type': contentType,
    },
    expiresIn,
  };
}

/**
 * Obtiene metadatos de un objeto (HEAD).
 */
export async function head(key: string, client = r2Client): Promise<HeadObjectResult> {
  const cfg = requireR2Config();
  const command = new HeadObjectCommand({
    Bucket: cfg.bucket,
    Key: key,
  });

  const response = await client.send(command);

  return {
    contentType: response.ContentType,
    contentLength: response.ContentLength,
    lastModified: response.LastModified,
  };
}

/**
 * Obtiene un rango de bytes de un objeto (GET con Range).
 */
export async function getRange(key: string, start: number, end: number): Promise<GetRangeResult> {
  const cfg = requireR2Config();
  const client = requireR2Client();
  const command = new GetObjectCommand({
    Bucket: cfg.bucket,
    Key: key,
    Range: `bytes=${start}-${end}`,
  });

  const response = await client.send(command);

  return {
    body: response.Body as ReadableStream<Uint8Array> | NodeJS.ReadableStream,
    contentType: response.ContentType,
    contentLength: response.ContentLength,
  };
}

/**
 * Sube un objeto a R2 (PUT).
 */
export async function put(
  key: string,
  body: Buffer | Uint8Array | string | NodeJS.ReadableStream | ReadableStream<Uint8Array>,
  contentType: string,
): Promise<void> {
  const cfg = requireR2Config();
  const client = requireR2Client();
  const input: PutObjectCommandInput = {
    Bucket: cfg.bucket,
    Key: key,
    Body: body as unknown as NonNullable<PutObjectCommandInput['Body']>,
    ContentType: contentType,
  };

  const command = new PutObjectCommand(input);
  await client.send(command);
}

export async function copy(sourceKey: string, destKey: string, client = r2Client): Promise<void> {
  const { bucket } = requireR2Config();
  const command = new CopyObjectCommand({
    Bucket: bucket,
    // Las claves actuales solo usan segmentos seguros en una URL.
    CopySource: `${bucket}/${sourceKey}`,
    Key: destKey,
  });

  await client.send(command);
}

/**
 * Elimina un objeto de R2 (DELETE).
 */
export async function del(key: string, client = r2Client): Promise<void> {
  const cfg = requireR2Config();
  const command = new DeleteObjectCommand({
    Bucket: cfg.bucket,
    Key: key,
  });

  await client.send(command);
}

export { del as delete };

async function solicitudDeTransicion<T>(enviar: (client: S3Client) => Promise<T>): Promise<T> {
  try {
    return await enviar(clienteDeTransicion());
  } catch (error) {
    if (
      error instanceof S3ServiceException &&
      error.$metadata.attempts === 1 &&
      (error.$metadata.httpStatusCode === 403 || error.$metadata.httpStatusCode === 412)
    ) {
      throw new RechazoDefinitivoMedia(error);
    }
    throw error;
  }
}

export const r2Transicion = {
  head: (key: string) => solicitudDeTransicion((client) => head(key, client)),
  copy: (source: string, dest: string) =>
    solicitudDeTransicion((client) => copy(source, dest, client)),
  del: (key: string) => solicitudDeTransicion((client) => del(key, client)),
};
