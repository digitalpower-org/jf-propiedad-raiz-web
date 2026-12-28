// Adaptadores Firestore de `LegalesRepository` y `AliadosRepository`: documentos únicos de `pages/`.

import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';

import type {
  AliadosContenido,
  AliadosRepository,
  LegalesRepository,
  TextoLegalContenido,
} from '../../application/ports/paginas-repository';
import { ApiError } from '../../domain/errors/api-error';
import { errorCode } from '../../domain/errors/errorCatalog';

const traducible = z.object({
  es: z.string(),
  en: z.string().optional(),
  autoTranslate: z.boolean().optional(),
  enPendiente: z.boolean().optional(),
});

const textoLegalGuardado = z.object({
  introduccion: traducible,
  secciones: z.array(z.object({ id: z.string(), titulo: traducible, cuerpo: traducible })),
  borrador: z.boolean(),
  updatedAt: z.string(),
});

const aliadosGuardados = z.object({
  empresas: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      enlace: z.string().optional(),
      logo: z
        .object({
          derivados: z.array(z.object({ clave: z.string(), ancho: z.number(), alto: z.number() })),
        })
        .optional(),
    }),
  ),
  updatedAt: z.string(),
});

/** Firestore rechaza `undefined`: se quitan esas claves, también las anidadas. */
function sinIndefinidos(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(sinIndefinidos);
  if (typeof valor !== 'object' || valor === null) return valor;
  return Object.fromEntries(
    Object.entries(valor)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, sinIndefinidos(v)]),
  );
}

/** Guarda el documento completo si nadie lo cambió desde que se abrió el editor. */
async function guardarDocumento(
  db: Firestore,
  ruta: string,
  contenido: TextoLegalContenido | AliadosContenido,
  esperado: string | null,
): Promise<string> {
  const ref = db.doc(ruta);
  const ahora = new Date().toISOString();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const vigente: unknown = snap.exists ? snap.get('updatedAt') : null;
    if (vigente !== esperado) {
      throw new ApiError(errorCode.conflict, 'updatedAt desactualizado');
    }
    tx.set(ref, { ...Object(sinIndefinidos(contenido)), updatedAt: ahora });
  });
  return ahora;
}

export function createFirestoreLegalesRepository(db: Firestore): LegalesRepository {
  const ruta = (documento: string) => `pages/legal-${documento}`;
  return {
    async obtener(documento) {
      const snap = await db.doc(ruta(documento)).get();
      return snap.exists ? textoLegalGuardado.parse(snap.data()) : null;
    },
    async guardar(documento, contenido, esperado) {
      const updatedAt = await guardarDocumento(db, ruta(documento), contenido, esperado);
      return { ...contenido, updatedAt };
    },
  };
}

export function createFirestoreAliadosRepository(db: Firestore): AliadosRepository {
  const ruta = 'pages/aliados';
  return {
    async obtener() {
      const snap = await db.doc(ruta).get();
      return snap.exists ? aliadosGuardados.parse(snap.data()) : null;
    },
    async guardar(contenido, esperado) {
      const updatedAt = await guardarDocumento(db, ruta, contenido, esperado);
      return { ...contenido, updatedAt };
    },
  };
}
