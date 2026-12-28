import 'server-only';
import type { DocumentoLegal, ContenidoLegal } from '@/lib/textos-legales';
import { infoLegal, textoLegalBase } from '@/lib/textos-legales';
import { loadMessages } from '@/i18n/messages';
import { backendUrl } from '@/server/backend-url';
import { cabecerasLecturaPublica } from '@/server/cabeceras-lectura';

interface CuerpoLegal {
  success?: boolean;
  data?: unknown;
}

function esContenidoLegal(datos: unknown): datos is ContenidoLegal {
  return (
    typeof datos === 'object' &&
    datos !== null &&
    'introduccion' in datos &&
    'secciones' in datos &&
    Array.isArray(datos.secciones) &&
    'borrador' in datos &&
    'updatedAt' in datos
  );
}

/** Texto base del código, con los dos idiomas. */
export async function legalBase(documento: DocumentoLegal): Promise<ContenidoLegal> {
  const [es, en] = await Promise.all([loadMessages('es'), loadMessages('en')]);
  return textoLegalBase(infoLegal(documento)!.base, es, en);
}

/** Texto guardado desde el panel, o `null` si nadie lo ha editado (404). */
export async function fetchLegalServer(documento: DocumentoLegal): Promise<ContenidoLegal | null> {
  const res = await fetch(backendUrl(`/api/v1/legal/${documento}`), {
    headers: await cabecerasLecturaPublica(),
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`El backend respondió ${res.status} al pedir «${documento}».`);
  const cuerpo = (await res.json()) as CuerpoLegal;
  if (!cuerpo.success || !esContenidoLegal(cuerpo.data)) {
    throw new Error(`Respuesta inesperada del backend al pedir «${documento}».`);
  }
  return cuerpo.data;
}

const ultimoLeido = new Map<DocumentoLegal, ContenidoLegal>();

/**
 * Texto que ve el visitante. Una página legal no puede quedar en blanco: si el backend falla se
 * muestra lo último que leyó este servidor y, si aún no leyó nada, el texto base.
 */
export async function textoLegalPublico(documento: DocumentoLegal): Promise<ContenidoLegal> {
  // Fuera del `try`: lee `headers()`, y Next necesita recibir su señal de página dinámica.
  await cabecerasLecturaPublica();
  try {
    const texto = (await fetchLegalServer(documento)) ?? (await legalBase(documento));
    ultimoLeido.set(documento, texto);
    return texto;
  } catch (error) {
    console.error(`[legales] No se pudo leer «${documento}»:`, error);
    return ultimoLeido.get(documento) ?? legalBase(documento);
  }
}
