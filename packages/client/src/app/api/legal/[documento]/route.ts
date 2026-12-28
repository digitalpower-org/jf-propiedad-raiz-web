/**
 * Textos legales editables (US4.6).
 *
 * GET /api/legal/{documento} → /api/v1/legal/{documento} (public)
 * PUT /api/legal/{documento} → /api/v1/legal/{documento} (session)
 */

import { bffRoute, delegateToBackend } from '@/server/bff-helper';

const handler = bffRoute(
  async (request, ctx, { params }: { params: Promise<{ documento: string }> }) => {
    const { documento } = await params;
    return delegateToBackend(request, ctx, { documento });
  },
);

export const GET = handler;
export const PUT = handler;
