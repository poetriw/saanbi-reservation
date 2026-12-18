import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const ADMIN_COOKIE_NAME = 'saanbi_admin_session';
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
export const ADMIN_SESSION_TTL_MS = ADMIN_SESSION_TTL_SECONDS * 1000;

// Ephemeral strong fallback signing key if ADMIN_SECRET_KEY is not yet configured.
// Stored only in server process memory; never written to disk or hardcoded as a literal secret.
const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

interface RuntimePasswordClaim {
  saltHex: string;
  hashHex: string;
}

let runtimePasswordClaim: RuntimePasswordClaim | null = null;

// Dedicated in-memory rate limit bucket for admin auth attempts
const authRateBuckets = new Map<string, { count: number; resetAt: number }>();
const AUTH_RATE_LIMIT_MAX = 15;
const AUTH_RATE_WINDOW_MS = 5 * 60_000;

export function isAuthRateLimited(ip: string): boolean {
  const key = ip || 'unknown';
  const now = Date.now();
  const entry = authRateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    authRateBuckets.set(key, { count: 1, resetAt: now + AUTH_RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > AUTH_RATE_LIMIT_MAX;
}

export function getAdminSigningSecret(): string {
  const envSecret = (process.env.ADMIN_SECRET_KEY || '').trim();
  return envSecret || EPHEMERAL_SIGNING_SECRET;
}

export function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

export function getAuthConfigStatus(): {
  configured: boolean;
  authSource: 'env' | 'runtime_claimed' | 'unconfigured';
  secretKeyConfigured: boolean;
} {
  const envPass = getEnvAdminPassword();
  const secretKeyConfigured = Boolean((process.env.ADMIN_SECRET_KEY || '').trim());
  if (envPass.length > 0) {
    return { configured: true, authSource: 'env', secretKeyConfigured };
  }
  if (runtimePasswordClaim) {
    return { configured: true, authSource: 'runtime_claimed', secretKeyConfigured };
  }
  return { configured: false, authSource: 'unconfigured', secretKeyConfigured };
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyAdminPassword(candidate: string): {
  valid: boolean;
  reason?: 'unconfigured' | 'invalid';
} {
  const envPass = getEnvAdminPassword();
  if (envPass.length > 0) {
    return timingSafeStringEqual(candidate, envPass)
      ? { valid: true }
      : { valid: false, reason: 'invalid' };
  }

  if (runtimePasswordClaim) {
    const derived = crypto.scryptSync(
      candidate,
      Buffer.from(runtimePasswordClaim.saltHex, 'hex'),
      64
    );
    const stored = Buffer.from(runtimePasswordClaim.hashHex, 'hex');
    const match = derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
    return match ? { valid: true } : { valid: false, reason: 'invalid' };
  }

  return { valid: false, reason: 'unconfigured' };
}

export function claimInitialRuntimePassword(password: string): {
  ok: boolean;
  error?: string;
} {
  if (getEnvAdminPassword().length > 0 || runtimePasswordClaim !== null) {
    return {
      ok: false,
      error: 'Password admin sudah dikonfigurasi dan dikunci.',
    };
  }
  if (password.length < 6 || password.length > 128) {
    return {
      ok: false,
      error: 'Password minimal 6 karakter dan maksimal 128 karakter.',
    };
  }
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  runtimePasswordClaim = {
    saltHex: salt.toString('hex'),
    hashHex: hash.toString('hex'),
  };
  return { ok: true };
}

export function resetRuntimeClaimForTests(): void {
  runtimePasswordClaim = null;
}

export interface SessionTokenPayload {
  role: 'admin';
  iat: number;
  exp: number;
}

export function signAdminSessionToken(nowMs = Date.now()): {
  token: string;
  expiresAt: number;
} {
  const expiresAt = nowMs + ADMIN_SESSION_TTL_MS;
  const payloadObj: SessionTokenPayload = {
    role: 'admin',
    iat: nowMs,
    exp: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getAdminSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt,
  };
}

export function verifyAdminSessionToken(token: string | undefined | null, nowMs = Date.now()): {
  valid: boolean;
  payload?: SessionTokenPayload;
} {
  if (!token || typeof token !== 'string') {
    return { valid: false };
  }
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return { valid: false };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64 || sigB64.includes('.')) {
    return { valid: false };
  }

  const expectedSig = crypto
    .createHmac('sha256', getAdminSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SessionTokenPayload>;

    if (
      parsed.role !== 'admin' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      nowMs >= parsed.exp
    ) {
      return { valid: false };
    }

    return {
      valid: true,
      payload: {
        role: 'admin',
        iat: parsed.iat,
        exp: parsed.exp,
      },
    };
  } catch {
    return { valid: false };
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  const pairs = cookieHeader.split(';');
  for (const rawPair of pairs) {
    const eqIdx = rawPair.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = rawPair.slice(0, eqIdx).trim();
    const val = rawPair.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function readAdminCookieFromRequest(req: Pick<IncomingMessage, 'headers'>): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[ADMIN_COOKIE_NAME] || null;
}

export function buildAdminSessionCookieHeader(token: string): string {
  return `${ADMIN_COOKIE_NAME}=${encodeURIComponent(
    token
  )}; Path=/; Max-Age=${ADMIN_SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=Strict`;
}

export function buildClearAdminCookieHeader(): string {
  return `${ADMIN_COOKIE_NAME}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Strict`;
}

export function setNoCacheAdminHeaders(res: ServerResponse): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

export function isSameOriginMutation(req: Pick<IncomingMessage, 'headers'>): boolean {
  const rawOrigin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (typeof rawOrigin === 'string' && rawOrigin.length > 0) {
    try {
      const originHost = new URL(rawOrigin).host.toLowerCase();
      return Boolean(hostHeader && originHost === hostHeader);
    } catch {
      return false;
    }
  }

  const rawReferer = req.headers.referer;
  if (typeof rawReferer === 'string' && rawReferer.length > 0) {
    try {
      const refHost = new URL(rawReferer).host.toLowerCase();
      return Boolean(hostHeader && refHost === hostHeader);
    } catch {
      return false;
    }
  }

  // Non-browser curl/API clients without Origin/Referer must still hold a valid HttpOnly cookie
  return true;
}
