/**
 * Empresas aliadas de la portada (US4.7).
 *
 * GET /api/partners → /api/v1/partners (public)
 * PUT /api/partners → /api/v1/partners (session)
 */

import { bffRoute, delegateToBackend } from '@/server/bff-helper';

export const GET = bffRoute((request, ctx) => delegateToBackend(request, ctx));

export const PUT = bffRoute((request, ctx) => delegateToBackend(request, ctx));
