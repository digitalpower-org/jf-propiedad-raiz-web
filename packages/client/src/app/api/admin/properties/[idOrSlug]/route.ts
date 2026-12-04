/**
 * GET /api/admin/properties/{idOrSlug} → /api/v1/properties/{idOrSlug} (session).
 * Detalle para el editor del panel. Es la misma ruta interna del detalle público, pero con sesión:
 * el BFF envía la identidad del admin (X-User-*) y el backend (guard optionalAdmin) incluye los
 * inmuebles ocultos. La ruta pública /api/properties/{idOrSlug} no lee la cookie.
 */

import { bffRoute, delegateToBackend } from '@/server/bff-helper';

export const GET = bffRoute(
  async (request, ctx, { params }: { params: Promise<{ idOrSlug: string }> }) => {
    const { idOrSlug } = await params;
    return delegateToBackend(request, ctx, { idOrSlug });
  },
);
