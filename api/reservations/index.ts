import type { ServerResponse } from 'node:http';
import {
  BookingConflictError,
  createAtomicReservationPg,
  DatabaseNotConfiguredError,
  ValidationError,
} from '../_lib/postgres.js';
import { getClientIp, readJsonBody, sendJson, type VercelRequestLike } from '../_lib/vercelHelpers.js';

const rateBucket = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateBucket.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 15;
}

export default async function handler(req: VercelRequestLike, res: ServerResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  if (isRateLimited(getClientIp(req))) {
    sendJson(res, 429, {
      ok: false,
      error: 'Terlalu banyak permintaan reservasi. Silakan coba lagi dalam 1 menit.',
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

  try {
    const booking = await createAtomicReservationPg({
      fullName: typeof body.fullName === 'string' ? body.fullName : '',
      whatsapp: typeof body.whatsapp === 'string' ? body.whatsapp : '',
      instagram: typeof body.instagram === 'string' ? body.instagram : '',
      serviceId: typeof body.serviceId === 'string' ? body.serviceId : '',
      date: typeof body.date === 'string' ? body.date : '',
      time: typeof body.time === 'string' ? body.time : '',
      notes: typeof body.notes === 'string' ? body.notes : '',
    });

    sendJson(res, 201, {
      ok: true,
      storage: 'postgres',
      booking,
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      sendJson(res, 503, { ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof ValidationError) {
      sendJson(res, 400, { ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof BookingConflictError) {
      sendJson(res, 409, { ok: false, code: err.code, error: err.message });
      return;
    }
    console.error('POST /api/reservations error:', err instanceof Error ? err.message : err);
    sendJson(res, 500, {
      ok: false,
      error: 'Gagal menyimpan reservasi ke PostgreSQL. Silakan coba lagi.',
    });
  }
}
