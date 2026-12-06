/**
 * GET /api/admin/services/{idOrSlug} → /api/v1/services/{idOrSlug} (session).
 * Detalle para el editor del panel (US4.4). Misma ruta interna que el detalle público, pero con
 * sesión: con la identidad del admin y `includeHidden=true` el backend incluye los ocultos.
 */

import { bffRoute, delegateToBackend } from '@/server/bff-helper';

export const GET = bffRoute(
  async (request, ctx, { params }: { params: Promise<{ idOrSlug: string }> }) => {
    const { idOrSlug } = await params;
    return delegateToBackend(request, ctx, { idOrSlug });
  },
);
