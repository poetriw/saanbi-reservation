import type { ServerResponse } from 'node:http';
import {
  isSameOriginMutation,
  readAdminCookieFromRequest,
  setNoCacheAdminHeaders,
  verifyAdminSessionToken,
} from './_lib/adminAuth.js';
import {
  createServicePg,
  DatabaseNotConfiguredError,
  deleteServicePg,
  isDatabaseConfigured,
  listServicesPg,
  NotFoundError,
  updateServicePg,
  ValidationError,
  type ServiceTier,
} from './_lib/postgres.js';
import { readJsonBody, sendJson, type VercelRequestLike } from './_lib/vercelHelpers.js';

function extractServicePayload(body: Record<string, unknown>) {
  return {
    name: typeof body.name === 'string' ? body.name : '',
    subtitle: typeof body.subtitle === 'string' ? body.subtitle : '',
    price: Number(body.price),
    durationMinutes: Number(body.durationMinutes),
    description: typeof body.description === 'string' ? body.description : '',
    includes: Array.isArray(body.includes)
      ? body.includes.filter((item): item is string => typeof item === 'string')
      : [],
    tier: (body.tier === 'combo' ? 'combo' : 'primary') as ServiceTier,
    sortOrder:
      typeof body.sortOrder === 'number' && Number.isInteger(body.sortOrder)
        ? body.sortOrder
        : undefined,
  };
}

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
      const services = await listServicesPg();
      sendJson(res, 200, { ok: true, storage: 'postgres', services });
    } catch (err) {
      if (err instanceof DatabaseNotConfiguredError) {
        sendJson(res, 503, { ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('GET /api/admin-services error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, { ok: false, error: 'Gagal memuat daftar layanan.' });
    }
    return;
  }

  if (!isSameOriginMutation(req)) {
    sendJson(res, 403, { ok: false, error: 'Origin tidak diizinkan.' });
    return;
  }

  if (req.method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 413, { ok: false, error: 'Payload terlalu besar.' });
      return;
    }

    try {
      const service = await createServicePg(extractServicePayload(body));
      const services = await listServicesPg();
      sendJson(res, 201, { ok: true, storage: 'postgres', service, services });
    } catch (err) {
      if (err instanceof ValidationError) {
        sendJson(res, 400, { ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        sendJson(res, 503, { ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('POST /api/admin-services error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, { ok: false, error: 'Gagal menambah layanan.' });
    }
    return;
  }

  if (req.method === 'PATCH') {
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 413, { ok: false, error: 'Payload terlalu besar.' });
      return;
    }

    const id = typeof body.id === 'string' ? body.id : '';
    try {
      const service = await updateServicePg(id, extractServicePayload(body));
      const services = await listServicesPg();
      sendJson(res, 200, { ok: true, storage: 'postgres', service, services });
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
      console.error('PATCH /api/admin-services error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, { ok: false, error: 'Gagal memperbarui layanan.' });
    }
    return;
  }

  if (req.method === 'DELETE') {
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
      await deleteServicePg(id);
      const services = await listServicesPg();
      sendJson(res, 200, { ok: true, storage: 'postgres', deletedId: id, services });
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
      console.error('DELETE /api/admin-services error:', err instanceof Error ? err.message : err);
      sendJson(res, 500, { ok: false, error: 'Gagal menghapus layanan.' });
    }
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Method not allowed' });
}
