import type { ServerResponse } from 'node:http';
import {
  isSameOriginMutation,
  readAdminCookieFromRequest,
  setNoCacheAdminHeaders,
  verifyAdminSessionToken,
} from './_lib/adminAuth.js';
import {
  BookingConflictError,
  DatabaseNotConfiguredError,
  deleteReservationPg,
  isDatabaseConfigured,
  listReservationsPg,
  NotFoundError,
  updateReservationStatusPg,
  ValidationError,
  type ReservationStatus,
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
      const reservations = await listReservationsPg();
      sendJson(res, 200, {
        ok: true,
        storage: 'postgres',
        reservations,
      });
    } catch (err) {
      if (err instanceof DatabaseNotConfiguredError) {
        sendJson(res, 503, { ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('GET /api/admin-reservations error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, {
        ok: false,
        error: 'Gagal memuat data reservasi dari PostgreSQL.',
      });
    }
    return;
  }

  if (req.method === 'PATCH') {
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

    const id = typeof body.id === 'string' ? body.id : '';
    const status = typeof body.status === 'string' ? (body.status as ReservationStatus) : '';

    try {
      const updated = await updateReservationStatusPg(id, status as ReservationStatus);
      sendJson(res, 200, {
        ok: true,
        storage: 'postgres',
        reservation: updated,
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        sendJson(res, 400, { ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof NotFoundError) {
        sendJson(res, 404, { ok: false, code: err.code, error: err.message });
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
      console.error('PATCH /api/admin-reservations error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, {
        ok: false,
        error: 'Gagal memperbarui status reservasi di PostgreSQL.',
      });
    }
    return;
  }

  if (req.method === 'DELETE') {
    if (!isSameOriginMutation(req)) {
      sendJson(res, 403, { ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }

    let id = '';
    const queryId = req.query?.id;
    if (typeof queryId === 'string' && queryId.trim()) {
      id = queryId.trim();
    } else if (req.url) {
      try {
        const parsed = new URL(req.url, 'http://localhost');
        id = (parsed.searchParams.get('id') || '').trim();
      } catch {
        id = '';
      }
    }
    if (!id) {
      try {
        const body = await readJsonBody(req);
        if (typeof body.id === 'string') id = body.id.trim();
      } catch {
        id = '';
      }
    }

    try {
      await deleteReservationPg(id);
      sendJson(res, 200, { ok: true, storage: 'postgres', deletedId: id });
    } catch (err) {
      if (err instanceof ValidationError) {
        sendJson(res, 400, { ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof NotFoundError) {
        sendJson(res, 404, { ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        sendJson(res, 503, { ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('DELETE /api/admin-reservations error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, {
        ok: false,
        error: 'Gagal menghapus reservasi dari PostgreSQL.',
      });
    }
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Method not allowed' });
}
