import type { ServerResponse } from 'node:http';
import {
  buildAdminSessionCookieHeader,
  isAuthRateLimited,
  isSameOriginMutation,
  setNoCacheAdminHeaders,
  signAdminSessionToken,
  verifyAdminPassword,
} from '../server/adminAuth';
import { getClientIp, readJsonBody, sendJson, type VercelRequestLike } from '../server/vercelHelpers';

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
      error: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit.',
    });
    return;
  }

  const body = await readJsonBody(req);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) {
    sendJson(res, 400, { ok: false, error: 'Password wajib diisi.' });
    return;
  }

  const check = verifyAdminPassword(password);
  if (!check.valid) {
    if (check.reason === 'unconfigured') {
      sendJson(res, 503, {
        ok: false,
        code: 'UNCONFIGURED',
        error: 'ADMIN_PASSWORD belum diatur pada environment server.',
      });
      return;
    }
    sendJson(res, 401, { ok: false, error: 'Password salah. Silakan periksa kembali.' });
    return;
  }

  const { token, expiresAt } = signAdminSessionToken();
  res.setHeader('Set-Cookie', buildAdminSessionCookieHeader(token));
  sendJson(res, 200, { ok: true, authenticated: true, expiresAt });
}
