import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_ADMIN_WA = '0895335648351';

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

/**
 * SSRF Guard: Only allow official Google Apps Script HTTPS webhook endpoints.
 */
function isSafeGoogleAppsScriptUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'script.google.com' || host === 'script.googleusercontent.com';
  } catch {
    return false;
  }
}

/**
 * SSRF Guard for Wablas domain allowlist.
 */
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

async function sendToGoogleSheets(payload: {
  timestamp: string;
  nama: string;
  whatsapp: string;
  tanggalReservasi: string;
  jamReservasi: string;
  layanan: string;
  catatan: string;
}): Promise<{ configured: boolean; synced: boolean; error?: string }> {
  const webhookUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
  if (!webhookUrl) {
    return { configured: false, synced: false };
  }
  if (!isSafeGoogleAppsScriptUrl(webhookUrl)) {
    return {
      configured: true,
      synced: false,
      error: 'URL webhook harus menggunakan HTTPS script.google.com.',
    };
  }

  try {
    const res = await fetchWithTimeout(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });
    if (!res.ok) {
      return { configured: true, synced: false, error: `HTTP ${res.status}` };
    }
    return { configured: true, synced: true };
  } catch (err) {
    return {
      configured: true,
      synced: false,
      error: err instanceof Error ? err.message : 'Sheets webhook timeout',
    };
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

interface InstagramCache {
  fetchedAt: number;
  items: Array<{
    id: string;
    caption: string;
    imageUrl: string;
    permalink: string;
    likes: number;
    timestamp: string;
  }>;
}

let igCache: InstagramCache | null = null;
const IG_CACHE_TTL_MS = 5 * 60_000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // Health & integration configuration status (non-sensitive booleans only)
  app.get('/api/integrations/status', (_req, res) => {
    const sheetsUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
    const provider = (process.env.WHATSAPP_PROVIDER || 'fonnte').trim().toLowerCase();
    const waConfigured =
      (provider === 'fonnte' && Boolean((process.env.FONNTE_TOKEN || '').trim())) ||
      (provider === 'wablas' && Boolean((process.env.WABLAS_TOKEN || '').trim())) ||
      (provider === 'twilio' &&
        Boolean((process.env.TWILIO_ACCOUNT_SID || '').trim()) &&
        Boolean((process.env.TWILIO_AUTH_TOKEN || '').trim()));

    res.json({
      sheetsConfigured: Boolean(sheetsUrl && isSafeGoogleAppsScriptUrl(sheetsUrl)),
      whatsappConfigured: waConfigured,
      whatsappProvider: provider,
      adminWhatsapp: (process.env.ADMIN_WHATSAPP_NUMBER || DEFAULT_ADMIN_WA).trim(),
      instagramGraphConfigured: Boolean((process.env.INSTAGRAM_ACCESS_TOKEN || '').trim()),
    });
  });

  // Google Sheets + Admin WhatsApp Notification Relay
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

    const timestamp = new Date().toISOString();
    const adminMessage = formatAdminWhatsAppMessage({
      fullName,
      whatsapp,
      date,
      time: `${time} WITA`,
      serviceName,
      notes,
    });

    const [sheetsResult, whatsappResult] = await Promise.all([
      sendToGoogleSheets({
        timestamp,
        nama: fullName,
        whatsapp,
        tanggalReservasi: date,
        jamReservasi: `${time} WITA`,
        layanan: serviceName,
        catatan: notes,
      }),
      sendAdminWhatsAppNotification(adminMessage),
    ]);

    res.json({
      ok: true,
      statusMessage: 'Data berhasil disimpan dan admin telah diberitahu',
      integrations: {
        sheetsConfigured: sheetsResult.configured,
        sheetsSynced: sheetsResult.synced,
        whatsappConfigured: whatsappResult.configured,
        whatsappNotified: whatsappResult.sent,
        whatsappProvider: whatsappResult.provider,
        adminWhatsapp: whatsappResult.target,
      },
      adminMessagePreview: adminMessage,
    });
  });

  // Instagram Graph API Feed Proxy (graceful curated fallback when token not configured)
  app.get('/api/instagram-feed', async (_req, res) => {
    const token = (process.env.INSTAGRAM_ACCESS_TOKEN || '').trim();
    if (!token) {
      res.json({ source: 'curated', items: [] });
      return;
    }

    if (igCache && Date.now() - igCache.fetchedAt < IG_CACHE_TTL_MS) {
      res.json({ source: 'graph_api', items: igCache.items });
      return;
    }

    try {
      const url = new URL('https://graph.instagram.com/me/media');
      url.searchParams.set(
        'fields',
        'id,caption,media_type,media_url,permalink,thumbnail_url,timestamp,like_count'
      );
      url.searchParams.set('limit', '6');
      url.searchParams.set('access_token', token);

      const response = await fetchWithTimeout(url.toString(), { method: 'GET' }, 7000);
      if (!response.ok) {
        res.json({ source: 'curated', items: [] });
        return;
      }

      const data = (await response.json()) as {
        data?: Array<{
          id?: string;
          caption?: string;
          media_type?: string;
          media_url?: string;
          thumbnail_url?: string;
          permalink?: string;
          timestamp?: string;
          like_count?: number;
        }>;
      };

      const items = (data.data ?? [])
        .map((post) => {
          const img = post.media_type === 'VIDEO' ? post.thumbnail_url : post.media_url;
          if (!img || !post.permalink) return null;
          return {
            id: String(post.id ?? Math.random()),
            caption: String(post.caption ?? 'Precision cut by @saannbi').slice(0, 140),
            imageUrl: img,
            permalink: post.permalink,
            likes: typeof post.like_count === 'number' ? post.like_count : 0,
            timestamp: String(post.timestamp ?? ''),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 6);

      if (items.length > 0) {
        igCache = { fetchedAt: Date.now(), items };
        res.json({ source: 'graph_api', items });
        return;
      }
      res.json({ source: 'curated', items: [] });
    } catch {
      res.json({ source: 'curated', items: [] });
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
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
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
