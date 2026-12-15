/**
 * POST /api/properties/{idOrSlug}/restore → /api/v1/properties/{idOrSlug}/restore (session).
 * Papelera (AC1.7.11): DELETED → HIDDEN.
 */

import { bffRoute, delegateToBackend } from '@/server/bff-helper';

const handler = bffRoute(
  async (request, ctx, { params }: { params: Promise<{ idOrSlug: string }> }) => {
    const { idOrSlug } = await params;
    return delegateToBackend(request, ctx, { idOrSlug });
  },
);

export const POST = handler;
