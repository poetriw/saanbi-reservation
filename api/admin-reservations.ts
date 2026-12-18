import type { ServerResponse } from 'node:http';
import {
  isSameOriginMutation,
  readAdminCookieFromRequest,
  setNoCacheAdminHeaders,
  verifyAdminSessionToken,
} from './_lib/adminAuth.js';
import {
  fetchReservationsFromGoogleSheets,
  isValidAdminStatus,
  updateReservationStatusInSheets,
} from './_lib/reservationStore.js';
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

  if (req.method === 'GET') {
    const data = await fetchReservationsFromGoogleSheets();
    sendJson(res, 200, { ok: true, ...data });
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

    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const statusRaw = body.status;
    const rowNumber =
      typeof body.rowNumber === 'number' && Number.isInteger(body.rowNumber) && body.rowNumber >= 2
        ? body.rowNumber
        : null;

    if (!id || !isValidAdminStatus(statusRaw)) {
      sendJson(res, 400, {
        ok: false,
        error: 'ID reservasi atau status tidak valid (Pending, Confirmed, atau Cancelled).',
      });
      return;
    }

    const result = await updateReservationStatusInSheets({
      id,
      rowNumber,
      status: statusRaw,
    });

    if (!result.ok) {
      sendJson(res, 502, {
        ok: false,
        error: result.error || 'Gagal memperbarui status reservasi.',
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      id,
      status: statusRaw,
      syncedToSheets: result.syncedToSheets,
    });
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Method not allowed' });
}
