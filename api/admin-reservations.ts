import type { ServerResponse } from 'node:http';
import {
  readAdminCookieFromRequest,
  setNoCacheAdminHeaders,
  verifyAdminSessionToken,
} from './_lib/adminAuth.js';
import { sendJson, type VercelRequestLike } from './_lib/vercelHelpers.js';

export default function handler(req: VercelRequestLike, res: ServerResponse): void {
  setNoCacheAdminHeaders(res);

  const token = readAdminCookieFromRequest(req);
  const verified = verifyAdminSessionToken(token);
  if (!verified.valid) {
    sendJson(res, 401, {
      ok: false,
      error: 'Akses ditolak. Sesi admin tidak valid atau sudah kedaluwarsa.',
    });
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  sendJson(res, 200, {
    ok: true,
    storage: 'firestore',
    collection: 'reservations',
  });
}
