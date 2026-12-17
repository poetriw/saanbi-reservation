import type { ServerResponse } from 'node:http';
import {
  getAuthConfigStatus,
  readAdminCookieFromRequest,
  setNoCacheAdminHeaders,
  verifyAdminSessionToken,
} from '../server/adminAuth';
import { sendJson, type VercelRequestLike } from '../server/vercelHelpers';

export default function handler(req: VercelRequestLike, res: ServerResponse): void {
  setNoCacheAdminHeaders(res);
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  const token = readAdminCookieFromRequest(req);
  const verified = verifyAdminSessionToken(token);
  const config = getAuthConfigStatus();

  sendJson(res, 200, {
    ok: true,
    authenticated: verified.valid,
    configured: config.configured,
    authSource: config.authSource,
    secretKeyConfigured: config.secretKeyConfigured,
    expiresAt: verified.payload?.exp ?? null,
  });
}
