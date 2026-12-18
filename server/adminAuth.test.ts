import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_TTL_SECONDS,
  buildAdminSessionCookieHeader,
  buildClearAdminCookieHeader,
  claimInitialRuntimePassword,
  getAuthConfigStatus,
  isSameOriginMutation,
  parseCookies,
  readAdminCookieFromRequest,
  resetRuntimeClaimForTests,
  signAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from '../api/_lib/adminAuth.js';

test('verifyAdminPassword uses ADMIN_PASSWORD env var when configured', () => {
  const prevPass = process.env.ADMIN_PASSWORD;
  resetRuntimeClaimForTests();
  try {
    process.env.ADMIN_PASSWORD = 'super-secret-barber-99';
    assert.equal(getAuthConfigStatus().authSource, 'env');
    assert.equal(verifyAdminPassword('super-secret-barber-99').valid, true);
    assert.equal(verifyAdminPassword('wrong-password').valid, false);
    assert.equal(verifyAdminPassword('wrong-password').reason, 'invalid');
  } finally {
    if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPass;
    resetRuntimeClaimForTests();
  }
});

test('runtime initial password setup locks permanently after first claim', () => {
  const prevPass = process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_PASSWORD;
  resetRuntimeClaimForTests();

  try {
    assert.equal(getAuthConfigStatus().configured, false);
    assert.equal(verifyAdminPassword('anything').reason, 'unconfigured');

    // Too short rejected
    assert.equal(claimInitialRuntimePassword('12345').ok, false);

    // Valid first claim succeeds
    assert.equal(claimInitialRuntimePassword('Barbershop!2026').ok, true);
    assert.equal(getAuthConfigStatus().authSource, 'runtime_claimed');
    assert.equal(verifyAdminPassword('Barbershop!2026').valid, true);
    assert.equal(verifyAdminPassword('wrong').valid, false);

    // Second claim attempt blocked
    assert.equal(claimInitialRuntimePassword('attacker-pass').ok, false);
  } finally {
    if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPass;
    resetRuntimeClaimForTests();
  }
});

test('signAdminSessionToken & verifyAdminSessionToken enforce HMAC integrity and 8-hour expiry', () => {
  const prevSecret = process.env.ADMIN_SECRET_KEY;
  process.env.ADMIN_SECRET_KEY = '0123456789abcdef0123456789abcdef';

  try {
    const now = 1_700_000_000_000;
    const { token, expiresAt } = signAdminSessionToken(now);
    assert.equal(expiresAt, now + ADMIN_SESSION_TTL_SECONDS * 1000);

    // Valid right after creation
    const validRes = verifyAdminSessionToken(token, now + 60_000);
    assert.equal(validRes.valid, true);
    assert.equal(validRes.payload?.role, 'admin');

    // Expired after 8 hours
    const expiredRes = verifyAdminSessionToken(token, expiresAt + 1);
    assert.equal(expiredRes.valid, false);

    // Tampered token rejected
    const [payloadB64, sigB64] = token.split('.');
    const flippedSig = `${sigB64.slice(0, -1)}${sigB64.endsWith('a') ? 'b' : 'a'}`;
    assert.equal(verifyAdminSessionToken(`${payloadB64}.${flippedSig}`, now + 1000).valid, false);
    assert.equal(verifyAdminSessionToken('malformed-token', now + 1000).valid, false);
  } finally {
    if (prevSecret === undefined) delete process.env.ADMIN_SECRET_KEY;
    else process.env.ADMIN_SECRET_KEY = prevSecret;
  }
});

test('cookie builders emit HttpOnly, Secure, SameSite=Strict, Max-Age=28800 and parse properly', () => {
  const header = buildAdminSessionCookieHeader('abc.def');
  assert.match(header, new RegExp(`^${ADMIN_COOKIE_NAME}=`));
  assert.match(header, /HttpOnly/i);
  assert.match(header, /Secure/i);
  assert.match(header, /SameSite=Strict/i);
  assert.match(header, /Max-Age=28800/);

  const clearHeader = buildClearAdminCookieHeader();
  assert.match(clearHeader, /Max-Age=0/);
  assert.match(clearHeader, /SameSite=Strict/i);

  const parsed = parseCookies(`foo=1; ${ADMIN_COOKIE_NAME}=abc%2Edef; bar=2`);
  assert.equal(parsed[ADMIN_COOKIE_NAME], 'abc.def');

  const extracted = readAdminCookieFromRequest({
    headers: { cookie: `${ADMIN_COOKIE_NAME}=tok123` },
  });
  assert.equal(extracted, 'tok123');
});

test('isSameOriginMutation blocks cross-origin browser requests', () => {
  assert.equal(
    isSameOriginMutation({
      headers: { host: 'saanbi.vercel.app', origin: 'https://saanbi.vercel.app' },
    }),
    true
  );
  assert.equal(
    isSameOriginMutation({
      headers: { host: 'saanbi.vercel.app', origin: 'https://evil.example.com' },
    }),
    false
  );
  assert.equal(
    isSameOriginMutation({
      headers: { host: 'localhost:3000', referer: 'http://localhost:3000/saanbi-kelola-x9' },
    }),
    true
  );
  assert.equal(
    isSameOriginMutation({
      headers: { host: 'localhost:3000', referer: 'https://evil.com/csrf' },
    }),
    false
  );
});
