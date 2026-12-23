import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_SERVICES,
  generateBookingCodeServer,
  getPostgresConnectionString,
  isDatabaseConfigured,
  isValidIndonesianWhatsApp,
  normalizeWhatsappServer,
  sanitizeInstagramServer,
  toSlotKeyServer,
  validateReservationPayload,
  ValidationError,
} from '../api/_lib/postgres.js';

test('canonical services exclude removed Rp 75.000 haircut package', () => {
  const keys = Object.keys(CANONICAL_SERVICES);
  assert.deepEqual(keys.sort(), [
    'delivery-haircut',
    'haircut-beard',
    'haircut-styling',
    'haircut-wash',
    'premium-package',
  ]);
  for (const svc of Object.values(CANONICAL_SERVICES)) {
    assert.notEqual(svc.price, 75000);
  }
});

test('getPostgresConnectionString prefers POSTGRES_URL then DATABASE_URL', () => {
  const prevPg = process.env.POSTGRES_URL;
  const prevDb = process.env.DATABASE_URL;
  const prevPrisma = process.env.POSTGRES_PRISMA_URL;
  try {
    delete process.env.POSTGRES_URL;
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_PRISMA_URL;
    assert.equal(isDatabaseConfigured(), false);
    assert.equal(getPostgresConnectionString(), '');

    process.env.DATABASE_URL = 'postgresql://user:pass@db.example.com/neondb';
    assert.equal(isDatabaseConfigured(), true);
    assert.equal(
      getPostgresConnectionString(),
      'postgresql://user:pass@db.example.com/neondb'
    );

    process.env.POSTGRES_URL = 'postgresql://user:pass@pg.example.com/verceldb';
    assert.equal(
      getPostgresConnectionString(),
      'postgresql://user:pass@pg.example.com/verceldb'
    );
  } finally {
    if (prevPg === undefined) delete process.env.POSTGRES_URL;
    else process.env.POSTGRES_URL = prevPg;
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevPrisma === undefined) delete process.env.POSTGRES_PRISMA_URL;
    else process.env.POSTGRES_PRISMA_URL = prevPrisma;
  }
});

test('validateReservationPayload enforces canonical service prices and rejects invalid data', () => {
  const valid = validateReservationPayload({
    fullName: 'Raka Pratama',
    whatsapp: '+62 812-3456-7890',
    instagram: 'rakapratama',
    serviceId: 'haircut-wash',
    date: '2026-12-25',
    time: '15:00',
    notes: 'Mid skin fade rapi',
  });

  assert.equal(valid.whatsapp, '081234567890');
  assert.equal(valid.instagram, '@rakapratama');
  assert.equal(valid.service.price, 95000);
  assert.equal(valid.slotKey, '2026-12-25_15-00');

  assert.throws(
    () =>
      validateReservationPayload({
        fullName: 'Raka',
        whatsapp: '081234567890',
        serviceId: 'haircut', // removed package
        date: '2026-12-25',
        time: '15:00',
        notes: 'Test',
      }),
    ValidationError
  );

  assert.throws(
    () =>
      validateReservationPayload({
        fullName: 'A',
        whatsapp: '081234567890',
        serviceId: 'haircut-wash',
        date: '2026-12-25',
        time: '15:00',
        notes: 'Test',
      }),
    ValidationError
  );

  assert.throws(
    () =>
      validateReservationPayload({
        fullName: 'Raka',
        whatsapp: '12345',
        serviceId: 'haircut-wash',
        date: '2026-12-25',
        time: '15:00',
        notes: 'Test',
      }),
    ValidationError
  );

  assert.throws(
    () =>
      validateReservationPayload({
        fullName: 'Raka',
        whatsapp: '081234567890',
        serviceId: 'haircut-wash',
        date: '25-12-2026',
        time: '15:00',
        notes: 'Test',
      }),
    ValidationError
  );

  assert.throws(
    () =>
      validateReservationPayload({
        fullName: 'Raka',
        whatsapp: '081234567890',
        serviceId: 'haircut-wash',
        date: '2026-12-25',
        time: '25:99',
        notes: 'Test',
      }),
    ValidationError
  );
});

test('phone, instagram, slot key, and booking code helpers format cleanly', () => {
  assert.equal(isValidIndonesianWhatsApp('081234567890'), true);
  assert.equal(isValidIndonesianWhatsApp('+6281234567890'), true);
  assert.equal(isValidIndonesianWhatsApp('0215551234'), false);
  assert.equal(normalizeWhatsappServer('+62 812-3456-7890'), '081234567890');
  assert.equal(sanitizeInstagramServer('saannbi!'), '@saannbi');
  assert.equal(sanitizeInstagramServer(''), '');
  assert.equal(toSlotKeyServer('2026-12-25', '10:00'), '2026-12-25_10-00');
  assert.match(generateBookingCodeServer('2026-12-25'), /^SNB-261225-[0-9A-F]{4}$/);
});
