import type { ServerResponse } from 'node:http';
import {
  buildClearAdminCookieHeader,
  isSameOriginMutation,
  setNoCacheAdminHeaders,
} from '../server/adminAuth';
import { sendJson, type VercelRequestLike } from '../server/vercelHelpers';

export default function handler(req: VercelRequestLike, res: ServerResponse): void {
  setNoCacheAdminHeaders(res);
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  if (!isSameOriginMutation(req)) {
    sendJson(res, 403, { ok: false, error: 'Origin tidak diizinkan.' });
    return;
  }
  res.setHeader('Set-Cookie', buildClearAdminCookieHeader());
  sendJson(res, 200, { ok: true, authenticated: false });
}
