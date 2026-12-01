// Adaptador Firestore de `ConsignmentEmailNotificationRepository` (T8).
//
// Persiste solo notificaciones de email de consignación con tag de admin.
// El id de documento es el `svix-id` del evento de Resend, lo que garantiza
// idempotencia ante replays del webhook. No se persiste PII.

import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';

import type { ConsignmentEmailNotificationRepository } from '../../application/ports/consignment-email-notification-repository';
import type { ResendNotification } from '../../application/consignments/resend-notification';

const COLECCION_NOTIFICACIONES = 'consignment_email_notifications';

const NotificacionFirestoreSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.string().min(1),
  requestId: z.string().min(1),
  consignmentKind: z.literal('admin'),
  createdAt: z.string().datetime(),
  receivedAt: z.string().datetime(),
  expiresAt: z.union([z.instanceof(Timestamp), z.string().datetime()]),
});

type NotificacionPersistida = ResendNotification & {
  readonly expiresAt: Timestamp | string;
};

function expiresAtToDate(expiresAt: Timestamp | string): Date {
  return expiresAt instanceof Timestamp ? expiresAt.toDate() : new Date(expiresAt);
}

function documentoANotificacion(data: unknown): NotificacionPersistida {
  const parsed = NotificacionFirestoreSchema.parse(data);
  return {
    eventId: parsed.eventId,
    eventType: parsed.eventType,
    createdAt: parsed.createdAt,
    receivedAt: parsed.receivedAt,
    expiresAt: parsed.expiresAt,
  };
}

function esVigente(expiresAt: Timestamp | string, now: Date): boolean {
  return expiresAtToDate(expiresAt) > now;
}

function tieneCodigo(error: unknown): error is { code: unknown } {
  return error !== null && typeof error === 'object' && 'code' in error;
}

function esErrorDocumentoYaExiste(error: unknown): boolean {
  // Firestore emulado devuelve el código numérico gRPC 6 (ALREADY_EXISTS) en
  // lugar del string 'already-exists'. Ambos significan "documento ya existe",
  // por lo que un replay del webhook con el mismo svix-id es un no-op intencional
  // y no debe propagar un 500 ni crear una notificación duplicada.
  return tieneCodigo(error) && (error.code === 'already-exists' || error.code === 6);
}

export function createFirestoreConsignmentEmailNotificationRepository(
  db: Firestore,
  options: { readonly now?: () => Date } = {},
): ConsignmentEmailNotificationRepository {
  const coleccion = db.collection(COLECCION_NOTIFICACIONES);
  const obtenerAhora = options.now ?? (() => new Date());

  async function appendIfAbsent(input: {
    readonly svixId: string;
    readonly requestId: string;
    readonly notification: ResendNotification;
    readonly expiresAt: Date;
  }): Promise<void> {
    try {
      await coleccion.doc(input.svixId).create({
        eventId: input.notification.eventId,
        eventType: input.notification.eventType,
        requestId: input.requestId,
        consignmentKind: 'admin',
        createdAt: input.notification.createdAt,
        receivedAt: input.notification.receivedAt,
        expiresAt: Timestamp.fromDate(input.expiresAt),
      });
    } catch (error) {
      // Replay del webhook: el documento ya existe. No-op intencional para
      // garantizar idempotencia. Cualquier otro error se propaga.
      if (esErrorDocumentoYaExiste(error)) return;
      throw error;
    }
  }

  async function listByRequestId(requestId: string): Promise<readonly ResendNotification[]> {
    const snap = await coleccion.where('requestId', '==', requestId).get();
    const ahora = obtenerAhora();

    return snap.docs
      .map((doc) => documentoANotificacion(doc.data()))
      .filter((n) => esVigente(n.expiresAt, ahora))
      .sort((a, b) => (a.receivedAt < b.receivedAt ? -1 : a.receivedAt > b.receivedAt ? 1 : 0))
      .map(({ expiresAt: _expiresAt, ...n }) => n);
  }

  return { appendIfAbsent, listByRequestId };
}
