/**
 * Constantes de Cloudflare R2 para media storage.
 * Evita valores hardcodeados en r2-media-storage.ts y otros archivos.
 */

export const R2_PREFIX_PENDING = 'pending/';
export const R2_PREFIX_DERIVADOS = 'derivados/';
export const R2_PREFIX_SOFTDELETED = 'softdeleted/';
export const R2_PRESIGN_EXPIRES_SECONDS = 900; // 15 minutos
export const R2_MIME_WEBP = 'image/webp';
export const R2_MIME_JPEG = 'image/jpeg';
