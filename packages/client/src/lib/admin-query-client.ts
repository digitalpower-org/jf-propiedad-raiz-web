/**
 * Cliente de TanStack Query del panel (US7.4, AC7.4.6 y AC5.4.9). Uno solo por pestaña: ir del
 * listado al editor y volver no repite peticiones mientras los datos estén frescos (60 s), y
 * volver a la pestaña no recarga nada. Cada escritura invalida las consultas del panel para que
 * el listado y los editores no muestren datos viejos.
 */
import { QueryClient, type QueryClientConfig } from '@tanstack/react-query';
import { ApiError } from './api-error';

export const FRESCURA_MS = 60_000;
const REINTENTOS_MAXIMOS = 3;

/**
 * AC5.4.9: errores de red o 5xx se reintentan hasta 3 veces; un 4xx no (no va a cambiar). Un
 * tiempo agotado tampoco: AC7.4.10 pide avisar a los 15 s, y reintentarlo solo haría esperar
 * un minuto; el aviso ofrece «Reintentar».
 */
export function debeReintentar(intentosFallidos: number, error: unknown): boolean {
  if (intentosFallidos >= REINTENTOS_MAXIMOS) return false;
  if (!(error instanceof ApiError)) return true;
  if (error.code === 'TIMEOUT') return false;
  const status = error.status ?? 0;
  return status === 0 || status >= 500;
}

function crear(opciones?: QueryClientConfig['defaultOptions']): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: FRESCURA_MS,
        refetchOnWindowFocus: false,
        retry: debeReintentar,
        ...opciones?.queries,
      },
      // Las escrituras nunca se repiten solas: podrían guardar dos veces.
      mutations: { retry: false, ...opciones?.mutations },
    },
  });
}

/**
 * Opciones de la consulta de un editor: siempre se pide la versión actual y no se guarda en
 * caché. El formulario arranca con esos datos y su `updatedAt`; si arrancara con una copia vieja,
 * el guardado terminaría en conflicto (409, AC4.1.8). La caché de 60 s es para los listados.
 */
export const CONSULTA_EDITOR = { staleTime: 0, gcTime: 0 } as const;

let cliente: QueryClient | null = null;

export function clienteAdmin(): QueryClient {
  cliente ??= crear();
  return cliente;
}

/**
 * Tras guardar, activar, ocultar, ordenar o eliminar, lo del panel queda viejo y se vuelve a
 * pedir. Desde un editor (`soloInactivas`) no se repite la carga del propio editor: el guardado
 * ya devolvió los datos nuevos.
 */
export function invalidarPanel({ soloInactivas = false } = {}): Promise<void> {
  return clienteAdmin().invalidateQueries({
    queryKey: ['admin'],
    refetchType: soloInactivas ? 'inactive' : 'active',
  });
}

/** Solo para pruebas: cliente nuevo, sin caché, con las opciones dadas. */
export function reiniciarClienteAdmin(opciones?: QueryClientConfig['defaultOptions']): void {
  cliente?.clear();
  cliente = crear(opciones);
}
