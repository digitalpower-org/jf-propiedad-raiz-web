/**
 * GET /api/admin/services → /api/v1/services (session).
 * Listado del panel (US4.4): con `includeHidden=true` el backend incluye los ocultos al ver la
 * identidad del admin (X-User-*) y cada ítem trae su `status`. La query se reenvía tal cual.
 */

import { bffRoute, delegateToBackend } from '@/server/bff-helper';

export const GET = bffRoute((request, ctx) => delegateToBackend(request, ctx));
