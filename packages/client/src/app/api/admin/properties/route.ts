/**
 * GET /api/admin/properties → /api/v1/admin/properties (session).
 * Listado del panel (AC4.1.1): activos y ocultos, paginado por cursor; la query se reenvía.
 */

import { bffRoute, delegateToBackend } from '@/server/bff-helper';

export const GET = bffRoute((request, ctx) => delegateToBackend(request, ctx));
