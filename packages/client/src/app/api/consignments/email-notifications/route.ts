/**
 * GET /api/consignments/email-notifications?requestId=… → /api/v1/consignments/email-notifications
 * (public). Nota de monitoreo de US3.2: el formulario consulta si el correo a Juan llegó.
 */

import { bffRoute, delegateToBackend } from '@/server/bff-helper';

export const GET = bffRoute((request, ctx) => delegateToBackend(request, ctx));
