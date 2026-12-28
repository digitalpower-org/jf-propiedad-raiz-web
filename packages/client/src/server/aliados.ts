import 'server-only';
import type { Foto } from '@jf/shared-types';
import { backendUrl } from '@/server/backend-url';
import { cabecerasLecturaPublica } from '@/server/cabeceras-lectura';

export interface EmpresaAliada {
  readonly id: string;
  readonly nombre: string;
  readonly enlace?: string;
  readonly logo?: Foto;
}

interface CuerpoAliados {
  success?: boolean;
  data?: { empresas?: EmpresaAliada[] };
}

/** Empresas aliadas de la portada (US4.7), en el orden del panel. */
export async function fetchAliadosServer(): Promise<readonly EmpresaAliada[]> {
  const res = await fetch(backendUrl('/api/v1/partners'), {
    headers: await cabecerasLecturaPublica(),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`El backend respondió ${res.status} al pedir las aliadas.`);
  const cuerpo = (await res.json()) as CuerpoAliados;
  if (!cuerpo.success || !Array.isArray(cuerpo.data?.empresas)) {
    throw new Error('Respuesta inesperada del backend al pedir las aliadas.');
  }
  return cuerpo.data.empresas;
}
