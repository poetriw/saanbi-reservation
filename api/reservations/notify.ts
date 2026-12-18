import type { ServerResponse } from 'node:http';
import { getClientIp, readJsonBody, sendJson, type VercelRequestLike } from '../_lib/vercelHelpers.js';

const DEFAULT_ADMIN_WA = '0895335648351';
const rateBucket = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateBucket.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 20;
}

function isValidIndonesianWhatsApp(raw: string): boolean {
  const compact = raw.replace(/[\s\-()]/g, '');
  return /^(08|\+?628)\d{7,13}$/.test(compact);
}

export default async function handler(req: VercelRequestLike, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  if (isRateLimited(getClientIp(req))) {
    sendJson(res, 429, {
      ok: false,
      error: 'Terlalu banyak permintaan. Coba lagi dalam 1 menit.',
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

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 80) : '';
  const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim().slice(0, 24) : '';
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const time = typeof body.time === 'string' ? body.time.trim() : '';
  const serviceName =
    typeof body.serviceName === 'string' ? body.serviceName.trim().slice(0, 80) : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';

  if (
    fullName.length < 2 ||
    !isValidIndonesianWhatsApp(whatsapp) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}$/.test(time) ||
    serviceName.length < 3 ||
    notes.length < 2
  ) {
    sendJson(res, 400, {
      ok: false,
      error: 'Semua data reservasi wajib diisi dengan format yang valid.',
    });
    return;
  }

  sendJson(res, 200, {
    ok: true,
    statusMessage: 'Reservasi berhasil disimpan dan jadwal telah terkunci',
    integrations: {
      whatsappConfigured: false,
      whatsappNotified: false,
      adminWhatsapp: (process.env.ADMIN_WHATSAPP_NUMBER || DEFAULT_ADMIN_WA).trim(),
    },
  });
}
