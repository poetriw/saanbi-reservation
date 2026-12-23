import type { ServerResponse } from 'node:http';
import {
  DatabaseNotConfiguredError,
  getPublicSchedulePg,
  isDatabaseConfigured,
} from './_lib/postgres.js';
import { sendJson, type VercelRequestLike } from './_lib/vercelHelpers.js';

export default async function handler(req: VercelRequestLike, res: ServerResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  if (!isDatabaseConfigured()) {
    sendJson(res, 503, {
      ok: false,
      code: 'DB_UNCONFIGURED',
      error:
        'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      publicSlots: [],
      blockedDates: [],
      customSlots: [],
    });
    return;
  }

  try {
    const schedule = await getPublicSchedulePg();
    sendJson(res, 200, {
      ok: true,
      storage: 'postgres',
      ...schedule,
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      sendJson(res, 503, {
        ok: false,
        code: err.code,
        error: err.message,
        publicSlots: [],
        blockedDates: [],
        customSlots: [],
      });
      return;
    }
    console.error('GET /api/schedule error:', err instanceof Error ? err.message : err);
    sendJson(res, 500, {
      ok: false,
      error: 'Gagal memuat jadwal ketersediaan dari PostgreSQL.',
    });
  }
}
