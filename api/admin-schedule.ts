import type { ServerResponse } from 'node:http';
import {
  isSameOriginMutation,
  readAdminCookieFromRequest,
  setNoCacheAdminHeaders,
  verifyAdminSessionToken,
} from './_lib/adminAuth.js';
import {
  addCustomSlotPg,
  BookingConflictError,
  DatabaseNotConfiguredError,
  getPublicSchedulePg,
  isDatabaseConfigured,
  removeCustomSlotPg,
  setDateBlockedPg,
  setSlotBlockedPg,
  ValidationError,
} from './_lib/postgres.js';
import { readJsonBody, sendJson, type VercelRequestLike } from './_lib/vercelHelpers.js';

export default async function handler(req: VercelRequestLike, res: ServerResponse): Promise<void> {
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

  if (!isDatabaseConfigured()) {
    sendJson(res, 503, {
      ok: false,
      code: 'DB_UNCONFIGURED',
      error:
        'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
    });
    return;
  }

  if (req.method === 'GET') {
    try {
      const schedule = await getPublicSchedulePg();
      sendJson(res, 200, { ok: true, storage: 'postgres', ...schedule });
    } catch (err) {
      if (err instanceof DatabaseNotConfiguredError) {
        sendJson(res, 503, { ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('GET /api/admin-schedule error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, { ok: false, error: 'Gagal memuat jadwal ketersediaan.' });
    }
    return;
  }

  if (req.method === 'POST') {
    if (!isSameOriginMutation(req)) {
      sendJson(res, 403, { ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 413, { ok: false, error: 'Payload terlalu besar.' });
      return;
    }

    const action = typeof body.action === 'string' ? body.action.trim() : '';
    const date = typeof body.date === 'string' ? body.date : '';
    const time = typeof body.time === 'string' ? body.time : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';
    const slotKey = typeof body.slotKey === 'string' ? body.slotKey : '';

    try {
      switch (action) {
        case 'block_slot':
          await setSlotBlockedPg(date, time, true);
          break;
        case 'unblock_slot':
          await setSlotBlockedPg(date, time, false);
          break;
        case 'block_date':
          await setDateBlockedPg(date, true, reason);
          break;
        case 'unblock_date':
          await setDateBlockedPg(date, false);
          break;
        case 'add_custom_slot':
          await addCustomSlotPg(date, time);
          break;
        case 'remove_custom_slot':
          await removeCustomSlotPg(slotKey);
          break;
        default:
          throw new ValidationError('Aksi pengelolaan jadwal tidak valid.');
      }

      const schedule = await getPublicSchedulePg();
      sendJson(res, 200, { ok: true, storage: 'postgres', ...schedule });
    } catch (err) {
      if (err instanceof ValidationError) {
        sendJson(res, 400, { ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof BookingConflictError) {
        sendJson(res, 409, { ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        sendJson(res, 503, { ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('POST /api/admin-schedule error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, { ok: false, error: 'Gagal memperbarui jadwal ketersediaan.' });
    }
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Method not allowed' });
}
