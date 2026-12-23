import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  buildAdminSessionCookieHeader,
  buildClearAdminCookieHeader,
  claimInitialRuntimePassword,
  getAuthConfigStatus,
  isAuthRateLimited,
  isSameOriginMutation,
  readAdminCookieFromRequest,
  setNoCacheAdminHeaders,
  signAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from './api/_lib/adminAuth.js';
import {
  addCustomSlotPg,
  BookingConflictError,
  createAtomicReservationPg,
  createServicePg,
  DatabaseNotConfiguredError,
  deleteReservationPg,
  deleteServicePg,
  getPublicSchedulePg,
  isDatabaseConfigured,
  listReservationsPg,
  listServicesPg,
  NotFoundError,
  removeCustomSlotPg,
  setDateBlockedPg,
  setSlotBlockedPg,
  updateReservationStatusPg,
  updateServicePg,
  ValidationError,
  type ReservationStatus,
  type ServiceTier,
} from './api/_lib/postgres.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_ADMIN_WA = '089653392237';

// Simple in-memory rate limiter for reservation notification endpoint
const rateBucket = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateBucket.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX;
}

function isSafeWablasDomain(domain: string): boolean {
  return /^[a-z0-9-]+\.wablas\.com$/i.test(domain.trim());
}

function normalizePhoneToIndonesia(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('62')) {
    return digits;
  }
  return digits;
}

function isValidIndonesianWhatsApp(raw: string): boolean {
  const compact = raw.replace(/[\s\-()]/g, '');
  return /^(08|\+?628)\d{7,13}$/.test(compact);
}

function formatAdminWhatsAppMessage(data: {
  fullName: string;
  whatsapp: string;
  date: string;
  time: string;
  serviceName: string;
  notes: string;
}): string {
  return [
    '📌 RESERVASI BARU',
    '',
    `Nama: ${data.fullName}`,
    `WhatsApp: ${data.whatsapp}`,
    `Tanggal: ${data.date}`,
    `Jam: ${data.time}`,
    `Layanan: ${data.serviceName}`,
    `Catatan: ${data.notes}`,
    '',
    'Mohon segera konfirmasi pelanggan.',
  ].join('\n');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendAdminWhatsAppNotification(message: string): Promise<{
  configured: boolean;
  sent: boolean;
  provider: string;
  target: string;
  error?: string;
}> {
  const targetRaw = (process.env.ADMIN_WHATSAPP_NUMBER || DEFAULT_ADMIN_WA).trim();
  const targetIntl = normalizePhoneToIndonesia(targetRaw);
  const provider = (process.env.WHATSAPP_PROVIDER || 'fonnte').trim().toLowerCase();

  try {
    if (provider === 'fonnte') {
      const token = (process.env.FONNTE_TOKEN || '').trim();
      if (!token) {
        return { configured: false, sent: false, provider: 'fonnte', target: targetRaw };
      }
      const formBody = new URLSearchParams({
        target: targetIntl,
        message,
        countryCode: '62',
      });
      const res = await fetchWithTimeout('https://api.fonnte.com/send', {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formBody.toString(),
      });
      return { configured: true, sent: res.ok, provider: 'fonnte', target: targetRaw };
    }

    if (provider === 'wablas') {
      const token = (process.env.WABLAS_TOKEN || '').trim();
      const domain = (process.env.WABLAS_DOMAIN || 'solo.wablas.com').trim();
      if (!token || !isSafeWablasDomain(domain)) {
        return { configured: false, sent: false, provider: 'wablas', target: targetRaw };
      }
      const res = await fetchWithTimeout(`https://${domain}/api/send-message`, {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: targetIntl,
          message,
        }),
      });
      return { configured: true, sent: res.ok, provider: 'wablas', target: targetRaw };
    }

    if (provider === 'twilio') {
      const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
      const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
      const from = (process.env.TWILIO_WHATSAPP_FROM || '').trim();
      if (!sid || !authToken || !from || !/^AC[a-zA-Z0-9]{32}$/.test(sid)) {
        return { configured: false, sent: false, provider: 'twilio', target: targetRaw };
      }
      const credentials = Buffer.from(`${sid}:${authToken}`).toString('base64');
      const formBody = new URLSearchParams({
        From: from.startsWith('whatsapp:') ? from : `whatsapp:${from}`,
        To: `whatsapp:+${targetIntl}`,
        Body: message,
      });
      const res = await fetchWithTimeout(
        `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${credentials}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: formBody.toString(),
        }
      );
      return { configured: true, sent: res.ok, provider: 'twilio', target: targetRaw };
    }

    return { configured: false, sent: false, provider, target: targetRaw };
  } catch (err) {
    return {
      configured: true,
      sent: false,
      provider,
      target: targetRaw,
      error: err instanceof Error ? err.message : 'WhatsApp API error',
    };
  }
}

function requireValidAdminSession(req: express.Request, res: express.Response): boolean {
  setNoCacheAdminHeaders(res);
  const token = readAdminCookieFromRequest(req);
  const verified = verifyAdminSessionToken(token);
  if (!verified.valid) {
    res.status(401).json({
      ok: false,
      error: 'Akses ditolak. Sesi admin tidak valid atau sudah kedaluwarsa.',
    });
    return false;
  }
  return true;
}

function injectNoIndexMeta(html: string): string {
  if (/name=["']robots["']/i.test(html)) {
    return html;
  }
  return html.replace(
    '<head>',
    '<head>\n    <meta name="robots" content="noindex, nofollow" />'
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    if (req.path === '/saanbi-kelola-x9' || req.path.startsWith('/saanbi-kelola-x9/')) {
      setNoCacheAdminHeaders(res);
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // Public non-PII schedule availability from PostgreSQL
  app.get('/api/schedule', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    if (!isDatabaseConfigured()) {
      res.status(503).json({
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
      res.json({
        ok: true,
        storage: 'postgres',
        ...schedule,
      });
    } catch (err) {
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({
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
      res.status(500).json({
        ok: false,
        error: 'Gagal memuat jadwal ketersediaan dari PostgreSQL.',
      });
    }
  });

  // Public atomic reservation creation in PostgreSQL
  app.post('/api/reservations', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak permintaan reservasi. Silakan coba lagi dalam 1 menit.',
      });
      return;
    }

    const body = req.body ?? {};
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
      res.status(201).json({
        ok: true,
        storage: 'postgres',
        booking,
      });
    } catch (err) {
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof ValidationError) {
        res.status(400).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof BookingConflictError) {
        res.status(409).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('POST /api/reservations error:', err instanceof Error ? err.message : err);
      res.status(500).json({
        ok: false,
        error: 'Gagal menyimpan reservasi ke PostgreSQL. Silakan coba lagi.',
      });
    }
  });

  // Optional WhatsApp Notification Relay (Primary DB is PostgreSQL)
  app.post('/api/reservations/notify', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak permintaan. Coba lagi dalam 1 menit.',
      });
      return;
    }

    const body = req.body ?? {};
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
      res.status(400).json({
        ok: false,
        error: 'Semua data reservasi wajib diisi dengan format yang valid.',
      });
      return;
    }

    const formattedTime = `${time} WITA`;
    const adminMessage = formatAdminWhatsAppMessage({
      fullName,
      whatsapp,
      date,
      time: formattedTime,
      serviceName,
      notes,
    });

    const whatsappResult = await sendAdminWhatsAppNotification(adminMessage);

    res.json({
      ok: true,
      statusMessage: 'Reservasi berhasil disimpan dan jadwal telah terkunci',
      integrations: {
        whatsappConfigured: whatsappResult.configured,
        whatsappNotified: whatsappResult.sent,
        whatsappProvider: whatsappResult.provider,
        adminWhatsapp: whatsappResult.target,
      },
      adminMessagePreview: adminMessage,
    });
  });

  // =========================================================================
  // HIDDEN ADMIN SESSION ENDPOINTS (/api/admin-*)
  // =========================================================================

  app.get('/api/admin-check', (req, res) => {
    setNoCacheAdminHeaders(res);
    const token = readAdminCookieFromRequest(req);
    const verified = verifyAdminSessionToken(token);
    const config = getAuthConfigStatus();

    res.json({
      ok: true,
      authenticated: verified.valid,
      configured: config.configured,
      authSource: config.authSource,
      secretKeyConfigured: config.secretKeyConfigured,
      expiresAt: verified.payload?.exp ?? null,
    });
  });

  app.post('/api/admin-setup', (req, res) => {
    setNoCacheAdminHeaders(res);
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    if (isAuthRateLimited(req.ip || 'unknown')) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak percobaan. Silakan tunggu beberapa menit.',
      });
      return;
    }

    const config = getAuthConfigStatus();
    if (config.configured) {
      res.status(403).json({
        ok: false,
        error: 'Password admin sudah dikonfigurasi dan terkunci.',
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const claimed = claimInitialRuntimePassword(password);
    if (!claimed.ok) {
      res.status(400).json({ ok: false, error: claimed.error });
      return;
    }

    const { token, expiresAt } = signAdminSessionToken();
    res.setHeader('Set-Cookie', buildAdminSessionCookieHeader(token));
    res.json({
      ok: true,
      authenticated: true,
      configured: true,
      authSource: 'runtime_claimed',
      expiresAt,
    });
  });

  app.post('/api/admin-login', (req, res) => {
    setNoCacheAdminHeaders(res);
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    if (isAuthRateLimited(req.ip || 'unknown')) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit.',
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({
        ok: false,
        error: 'Password wajib diisi.',
      });
      return;
    }

    const check = verifyAdminPassword(password);
    if (!check.valid) {
      if (check.reason === 'unconfigured') {
        res.status(503).json({
          ok: false,
          code: 'UNCONFIGURED',
          error: 'ADMIN_PASSWORD belum diatur pada environment server.',
        });
        return;
      }
      res.status(401).json({
        ok: false,
        error: 'Password salah. Silakan periksa kembali.',
      });
      return;
    }

    const { token, expiresAt } = signAdminSessionToken();
    res.setHeader('Set-Cookie', buildAdminSessionCookieHeader(token));
    res.json({
      ok: true,
      authenticated: true,
      expiresAt,
    });
  });

  app.post('/api/admin-logout', (req, res) => {
    setNoCacheAdminHeaders(res);
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    res.setHeader('Set-Cookie', buildClearAdminCookieHeader());
    res.json({ ok: true, authenticated: false });
  });

  app.get('/api/admin-reservations', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    try {
      const reservations = await listReservationsPg();
      res.json({
        ok: true,
        storage: 'postgres',
        reservations,
      });
    } catch (err) {
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('GET /api/admin-reservations error:', err instanceof Error ? err.message : err);
      res.status(500).json({
        ok: false,
        error: 'Gagal memuat data reservasi dari PostgreSQL.',
      });
    }
  });

  app.patch('/api/admin-reservations', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    const id = typeof req.body?.id === 'string' ? req.body.id : '';
    const status = typeof req.body?.status === 'string' ? req.body.status : '';

    try {
      const updated = await updateReservationStatusPg(id, status as ReservationStatus);
      res.json({
        ok: true,
        storage: 'postgres',
        reservation: updated,
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof NotFoundError) {
        res.status(404).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof BookingConflictError) {
        res.status(409).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('PATCH /api/admin-reservations error:', err instanceof Error ? err.message : err);
      res.status(500).json({
        ok: false,
        error: 'Gagal memperbarui status reservasi di PostgreSQL.',
      });
    }
  });

  app.delete('/api/admin-reservations', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    const rawId =
      typeof req.query?.id === 'string' && req.query.id.trim()
        ? req.query.id.trim()
        : typeof req.body?.id === 'string'
          ? req.body.id.trim()
          : '';

    try {
      await deleteReservationPg(rawId);
      res.json({ ok: true, storage: 'postgres', deletedId: rawId });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof NotFoundError) {
        res.status(404).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('DELETE /api/admin-reservations error:', err instanceof Error ? err.message : err);
      res.status(500).json({
        ok: false,
        error: 'Gagal menghapus reservasi dari PostgreSQL.',
      });
    }
  });

  // Admin schedule management (block/unblock hourly slots, block/unblock dates, extra custom slots)
  app.get('/api/admin-schedule', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    try {
      const schedule = await getPublicSchedulePg();
      res.json({ ok: true, storage: 'postgres', ...schedule });
    } catch (err) {
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('GET /api/admin-schedule error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Gagal memuat jadwal ketersediaan.' });
    }
  });

  app.post('/api/admin-schedule', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    const body = req.body ?? {};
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
      res.json({ ok: true, storage: 'postgres', ...schedule });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof BookingConflictError) {
        res.status(409).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('POST /api/admin-schedule error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Gagal memperbarui jadwal ketersediaan.' });
    }
  });

  // Admin services CRUD
  const extractServiceBody = (body: Record<string, unknown>) => ({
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
  });

  app.get('/api/admin-services', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    try {
      const services = await listServicesPg();
      res.json({ ok: true, storage: 'postgres', services });
    } catch (err) {
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('GET /api/admin-services error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Gagal memuat daftar layanan.' });
    }
  });

  app.post('/api/admin-services', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    try {
      const service = await createServicePg(extractServiceBody(req.body ?? {}));
      const services = await listServicesPg();
      res.status(201).json({ ok: true, storage: 'postgres', service, services });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('POST /api/admin-services error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Gagal menambah layanan.' });
    }
  });

  app.patch('/api/admin-services', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const id = typeof body.id === 'string' ? body.id : '';

    try {
      const service = await updateServicePg(id, extractServiceBody(body));
      const services = await listServicesPg();
      res.json({ ok: true, storage: 'postgres', service, services });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof NotFoundError) {
        res.status(404).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('PATCH /api/admin-services error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Gagal memperbarui layanan.' });
    }
  });

  app.delete('/api/admin-services', async (req, res) => {
    if (!requireValidAdminSession(req, res)) return;
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ ok: false, error: 'Origin tidak diizinkan.' });
      return;
    }
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error:
          'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.',
      });
      return;
    }

    const id =
      typeof req.query?.id === 'string' && req.query.id.trim()
        ? req.query.id.trim()
        : typeof req.body?.id === 'string'
          ? req.body.id.trim()
          : '';

    try {
      await deleteServicePg(id);
      const services = await listServicesPg();
      res.json({ ok: true, storage: 'postgres', deletedId: id, services });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof NotFoundError) {
        res.status(404).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        res.status(503).json({ ok: false, code: err.code, error: err.message });
        return;
      }
      console.error('DELETE /api/admin-services error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Gagal menghapus layanan.' });
    }
  });

  const httpServer = http.createServer(app);

  // Frontend serving: Vite middlewares in dev, static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : true,
      },
      appType: 'spa',
    });

    app.get(['/saanbi-kelola-x9', '/saanbi-kelola-x9/*'], async (req, res, next) => {
      setNoCacheAdminHeaders(res);
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(templatePath, 'utf-8');
        const transformed = await vite.transformIndexHtml(
          req.originalUrl,
          injectNoIndexMeta(rawHtml)
        );
        res.status(200).setHeader('Content-Type', 'text/html').end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));

    app.get(['/saanbi-kelola-x9', '/saanbi-kelola-x9/*'], (_req, res) => {
      setNoCacheAdminHeaders(res);
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        const html = fs.readFileSync(indexFile, 'utf-8');
        res.status(200).setHeader('Content-Type', 'text/html').end(injectNoIndexMeta(html));
      } else {
        res.status(404).send('Build output not found.');
      }
    });

    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SAANBI Barber Reservation server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
