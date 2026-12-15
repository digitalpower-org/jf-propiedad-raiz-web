import type { DocumentReference, Firestore, Transaction } from 'firebase-admin/firestore';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { z } from 'zod';

import type {
  ActivarPropertyResult,
  EliminarPropertyResult,
  OcultarPropertyResult,
  PropertyDto,
  PropertyTransitionLock,
  PropertyTransitionRepository,
  SoftDeleteOptions,
} from '../../application/ports/properties-repository';
import { ApiError } from '../../domain/errors/api-error';
import { errPropertyNotFound } from '../../domain/errors/error-messages';
import { errorCode } from '../../domain/errors/errorCatalog';
import { RETENCION_PROPIEDAD_MS } from '../../domain/properties/retencion';

const LEASE_MS = 10 * 60 * 1000;
const fechaIso = z.iso.datetime({ offset: true });

function fechaDe(value: unknown): Timestamp | undefined {
  if (value instanceof Timestamp) return value;
  const iso = fechaIso.safeParse(value);
  const ms = value instanceof Date ? value.getTime() : iso.success ? Date.parse(iso.data) : NaN;
  return Number.isFinite(ms) ? Timestamp.fromMillis(ms) : undefined;
}

function lockOcupado(data: Record<string, unknown>, ahora: number): boolean {
  const {
    transitionLockPhase: phase,
    transitionLockToken: token,
    transitionLockExpiresAt: vence,
  } = data;
  if (phase === undefined && token === undefined && vence === undefined) return false;
  return !(phase === 'acquired' && vence instanceof Timestamp && vence.toMillis() <= ahora);
}

function exigirLockLibre(data: Record<string, unknown>, ahora: number): void {
  if (lockOcupado(data, ahora)) {
    throw new ApiError(errorCode.conflict, 'El inmueble tiene una transición en curso');
  }
}

function exigirTokenVigente(data: Record<string, unknown>, lockToken: string, ahora: number): void {
  const {
    transitionLockToken: token,
    transitionLockExpiresAt: vence,
    transitionLockPhase: phase,
  } = data;
  if (
    !lockToken ||
    token !== lockToken ||
    !(vence instanceof Timestamp) ||
    vence.toMillis() <= ahora ||
    (phase !== 'acquired' && phase !== 'media')
  ) {
    throw new ApiError(errorCode.conflict, 'El bloqueo de transición no es válido o ha vencido');
  }
}

export function exigirPropiedadEditable(data: Record<string, unknown>, ahora: number): void {
  if (data.status === 'DELETED') {
    throw new ApiError(errorCode.conflict, 'El inmueble está eliminado');
  }
  exigirLockLibre(data, ahora);
}

function cambioRetencion(
  data: Record<string, unknown>,
  { fijarExpiracion }: Pick<SoftDeleteOptions, 'fijarExpiracion'>,
  ahora: number,
): Record<string, unknown> | undefined {
  const eliminado = data.status === 'DELETED';
  if (eliminado && fijarExpiracion && data.expiresAt instanceof Timestamp) return undefined;

  const deletedAt =
    (eliminado ? fechaDe(data.deletedAt) : undefined) ?? Timestamp.fromMillis(ahora);
  const retencion: Record<string, unknown> = {};
  if (!eliminado) retencion.status = 'DELETED';
  if (!eliminado || !(data.deletedAt instanceof Timestamp)) retencion.deletedAt = deletedAt;
  if (fijarExpiracion) {
    retencion.expiresAt = new Timestamp(
      deletedAt.seconds + RETENCION_PROPIEDAD_MS / 1000,
      deletedAt.nanoseconds,
    );
  } else if (data.expiresAt !== undefined) {
    retencion.expiresAt = FieldValue.delete();
  }
  return Object.keys(retencion).length
    ? { ...retencion, updatedAt: new Date(ahora).toISOString() }
    : undefined;
}

interface IntentoTransaccion {
  readonly tx: Transaction;
  readonly ref: DocumentReference;
  readonly data: Record<string, unknown>;
  readonly ahora: number;
}

export function createFirestorePropertyTransitions(
  db: Firestore,
  mapProperty: (snap: { readonly id: string; data(): unknown }) => PropertyDto,
  now: () => number,
) {
  const propiedades = db.collection('properties');
  const porId = (id: string) => db.doc(`properties/${id}`);

  async function resolverDocRef(idOrSlug: string): Promise<DocumentReference> {
    const ref = porId(idOrSlug);
    if ((await ref.get()).exists) return ref;
    const porSlug = await propiedades.where('slug', '==', idOrSlug).limit(1).get();
    const doc = porSlug.docs[0];
    if (doc) return doc.ref;
    throw new ApiError(errorCode.propertyNotFound, errPropertyNotFound(idOrSlug));
  }

  function transact<T>(
    ref: DocumentReference,
    action: (intento: IntentoTransaccion) => T,
  ): Promise<T> {
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.data();
      if (!snap.exists || !data) {
        throw new ApiError(errorCode.propertyNotFound, errPropertyNotFound(ref.id));
      }
      return action({ tx, ref, data, ahora: now() });
    });
  }

  async function acquireTransitionLock(idOrSlug: string): Promise<PropertyTransitionLock> {
    const ref = await resolverDocRef(idOrSlug);
    const lockToken = crypto.randomUUID();
    return transact(ref, ({ tx, data, ahora }) => {
      exigirLockLibre(data, ahora);
      const lockExpiresAtMs = ahora + LEASE_MS;
      tx.update(ref, {
        transitionLockToken: lockToken,
        transitionLockExpiresAt: Timestamp.fromMillis(lockExpiresAtMs),
        transitionLockPhase: 'acquired',
      });
      return {
        id: ref.id,
        lockToken,
        lockExpiresAtMs,
        property: mapProperty({ id: ref.id, data: () => data }),
        ...(data.expiresAt instanceof Timestamp && {
          expiresAt: data.expiresAt.toDate().toISOString(),
        }),
      };
    });
  }

  function enterTransitionMedia(id: string, lockToken: string): Promise<void> {
    return transact(porId(id), ({ tx, ref, data, ahora }) => {
      exigirTokenVigente(data, lockToken, ahora);
      if (data.transitionLockPhase !== 'media') tx.update(ref, { transitionLockPhase: 'media' });
    });
  }

  function releaseTransitionLock(id: string, lockToken: string): Promise<boolean> {
    return transact(porId(id), ({ tx, ref, data, ahora }) => {
      if (!lockToken || data.transitionLockToken !== lockToken) return false;
      const vence = data.transitionLockExpiresAt;
      // Una fase media vencida o de vigencia desconocida requiere conciliación manual.
      if (
        data.transitionLockPhase === 'media' &&
        (!(vence instanceof Timestamp) || vence.toMillis() <= ahora)
      )
        return false;
      tx.update(ref, {
        transitionLockToken: FieldValue.delete(),
        transitionLockExpiresAt: FieldValue.delete(),
        transitionLockPhase: FieldValue.delete(),
      });
      return true;
    });
  }

  function softDelete(id: string, options: SoftDeleteOptions): Promise<EliminarPropertyResult> {
    return transact(porId(id), ({ tx, ref, data, ahora }) => {
      exigirTokenVigente(data, options.lockToken, ahora);
      const cambios = cambioRetencion(data, options, ahora);
      if (cambios) tx.update(ref, cambios);
      return { property: mapProperty({ id: ref.id, data: () => ({ ...data, ...cambios }) }) };
    });
  }

  const restore: PropertyTransitionRepository['restore'] = (id, { lockToken }) =>
    transact(porId(id), ({ tx, ref, data, ahora }) => {
      exigirTokenVigente(data, lockToken, ahora);
      const restaurada = data.status === 'DELETED';
      const cambia = restaurada || data.deletedAt !== undefined || data.expiresAt !== undefined;
      const cambios = cambia
        ? { ...(restaurada && { status: 'HIDDEN' }), updatedAt: new Date(ahora).toISOString() }
        : undefined;
      if (cambios) {
        tx.update(ref, {
          ...cambios,
          deletedAt: FieldValue.delete(),
          expiresAt: FieldValue.delete(),
        });
      }
      return { property: mapProperty({ id: ref.id, data: () => ({ ...data, ...cambios }) }) };
    });

  function retirarExpiracion(id: string, lockToken: string): Promise<void> {
    return transact(porId(id), ({ tx, ref, data, ahora }) => {
      exigirTokenVigente(data, lockToken, ahora);
      if (data.expiresAt !== undefined) {
        tx.update(ref, {
          expiresAt: FieldValue.delete(),
          updatedAt: new Date(ahora).toISOString(),
        });
      }
    });
  }

  async function activate(idOrSlug: string): Promise<ActivarPropertyResult> {
    const ref = await resolverDocRef(idOrSlug);
    return transact(ref, ({ tx, data, ahora }) => {
      exigirPropiedadEditable(data, ahora);
      const updatedAt = new Date(ahora).toISOString();
      const primeraActivacion = data.status === 'HIDDEN' && data.fechaPublicacion === undefined;
      const cambios = {
        status: 'ACTIVE',
        updatedAt,
        ...(primeraActivacion && { fechaPublicacion: updatedAt }),
      };
      tx.update(ref, cambios);
      const property = mapProperty({ id: ref.id, data: () => ({ ...data, ...cambios }) });
      return {
        property,
        primeraActivacion,
        fechaPublicacion: property.fechaPublicacion ?? updatedAt,
      };
    });
  }

  async function hide(idOrSlug: string): Promise<OcultarPropertyResult> {
    const ref = await resolverDocRef(idOrSlug);
    return transact(ref, ({ tx, data, ahora }) => {
      exigirPropiedadEditable(data, ahora);
      const cambios = { status: 'HIDDEN', updatedAt: new Date(ahora).toISOString() };
      tx.update(ref, cambios);
      return { property: mapProperty({ id: ref.id, data: () => ({ ...data, ...cambios }) }) };
    });
  }

  return {
    resolverDocRef,
    transact,
    acquireTransitionLock,
    enterTransitionMedia,
    retirarExpiracion,
    releaseTransitionLock,
    softDelete,
    restore,
    activate,
    hide,
  };
}
