import type { ServerResponse } from 'node:http';
import {
  buildAdminSessionCookieHeader,
  claimInitialRuntimePassword,
  getAuthConfigStatus,
  isAuthRateLimited,
  isSameOriginMutation,
  setNoCacheAdminHeaders,
  signAdminSessionToken,
} from './_lib/adminAuth.js';
import { getClientIp, readJsonBody, sendJson, type VercelRequestLike } from './_lib/vercelHelpers.js';

export default async function handler(req: VercelRequestLike, res: ServerResponse): Promise<void> {
  setNoCacheAdminHeaders(res);
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  if (!isSameOriginMutation(req)) {
    sendJson(res, 403, { ok: false, error: 'Origin tidak diizinkan.' });
    return;
  }
  if (isAuthRateLimited(getClientIp(req))) {
    sendJson(res, 429, {
      ok: false,
      error: 'Terlalu banyak percobaan. Silakan tunggu beberapa menit.',
    });
    return;
  }

  const config = getAuthConfigStatus();
  if (config.configured) {
    sendJson(res, 403, {
      ok: false,
      error: 'Password admin sudah dikonfigurasi dan terkunci.',
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 413, { ok: false, error: 'Payload terlalu besar.' });
    return;
  }

  const password = typeof body.password === 'string' ? body.password : '';
  const claimed = claimInitialRuntimePassword(password);
  if (!claimed.ok) {
    sendJson(res, 400, { ok: false, error: claimed.error });
    return;
  }

  const { token, expiresAt } = signAdminSessionToken();
  res.setHeader('Set-Cookie', buildAdminSessionCookieHeader(token));
  sendJson(res, 200, {
    ok: true,
    authenticated: true,
    configured: true,
    authSource: 'runtime_claimed',
    expiresAt,
  });
}
