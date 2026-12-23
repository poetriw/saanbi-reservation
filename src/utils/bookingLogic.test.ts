import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminNotificationMessage,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  computeBookingAnalytics,
  computeSlotsForDate,
  createAdminSandboxSeed,
  generateBookingCode,
  isPastDate,
  isValidIndonesianWhatsApp,
  sanitizeInstagram,
  toSlotKey,
  validateReservationInput,
} from './bookingLogic';

const FIXED_NOW = new Date(2026, 11, 14, 12, 30, 0); // 2026-12-14 12:30
const TODAY = '2026-12-14';
const TOMORROW = '2026-12-15';
const YESTERDAY = '2026-12-13';

test('toSlotKey formats date and time deterministically', () => {
  assert.equal(toSlotKey('2026-12-15', '14:00'), '2026-12-15_14-00');
});

test('isPastDate rejects earlier dates and allows today or future', () => {
  assert.equal(isPastDate(YESTERDAY, TODAY), true);
  assert.equal(isPastDate(TODAY, TODAY), false);
  assert.equal(isPastDate(TOMORROW, TODAY), false);
});

test('isValidIndonesianWhatsApp validates 08, +628, and 628 formats strictly', () => {
  assert.equal(isValidIndonesianWhatsApp('0895335648351'), true);
  assert.equal(isValidIndonesianWhatsApp('+62 812-3456-7890'), true);
  assert.equal(isValidIndonesianWhatsApp('6285712345678'), true);
  assert.equal(isValidIndonesianWhatsApp('0215551234'), false);
  assert.equal(isValidIndonesianWhatsApp('12345'), false);
  assert.equal(isValidIndonesianWhatsApp('abc08123456789'), false);
});

test('computeSlotsForDate classifies past, booked, blocked, selected, and extra slots', () => {
  const slots = computeSlotsForDate({
    date: TODAY,
    selectedSlotKey: toSlotKey(TODAY, '15:00'),
    publicSlots: [
      { slotKey: toSlotKey(TODAY, '14:00'), date: TODAY, time: '14:00', status: 'booked' },
      { slotKey: toSlotKey(TODAY, '18:00'), date: TODAY, time: '18:00', status: 'blocked' },
    ],
    blockedDates: [],
    customSlots: [{ slotKey: toSlotKey(TODAY, '21:00'), date: TODAY, time: '21:00' }],
    now: FIXED_NOW,
  });

  const byTime = new Map(slots.map((s) => [s.time, s]));
  assert.equal(byTime.get('11:00')?.state, 'past');
  assert.equal(byTime.get('12:00')?.state, 'past');
  assert.equal(byTime.get('13:00')?.state, 'available');
  assert.equal(byTime.get('14:00')?.state, 'booked');
  assert.equal(byTime.get('15:00')?.state, 'selected');
  assert.equal(byTime.get('18:00')?.state, 'blocked');
  assert.equal(byTime.get('21:00')?.isExtra, true);
  assert.equal(byTime.get('21:00')?.state, 'available');
});

test('computeSlotsForDate marks all slots blocked when entire date is blocked', () => {
  const slots = computeSlotsForDate({
    date: TOMORROW,
    selectedSlotKey: null,
    publicSlots: [],
    blockedDates: [{ date: TOMORROW, reason: 'Hari Libur' }],
    customSlots: [],
    now: FIXED_NOW,
  });

  assert.ok(slots.every((s) => s.state === 'blocked'));
});

test('validateReservationInput requires all fields including notes, WA format, and blocks conflicts', () => {
  const missingErrors = validateReservationInput(
    {
      fullName: 'A',
      whatsapp: '123',
      instagram: '',
      serviceId: 'haircut-wash',
      date: YESTERDAY,
      time: '14:00',
      notes: '',
    },
    { now: FIXED_NOW, publicSlots: [], blockedDates: [] }
  );
  assert.ok(missingErrors.fullName);
  assert.ok(missingErrors.whatsapp);
  assert.ok(missingErrors.date);
  assert.ok(missingErrors.notes);

  const bookedErrors = validateReservationInput(
    {
      fullName: 'Raka Pratama',
      whatsapp: '081234567890',
      instagram: 'rakapratama',
      serviceId: 'haircut-styling',
      date: TOMORROW,
      time: '14:00',
      notes: 'Skin fade',
    },
    {
      now: FIXED_NOW,
      publicSlots: [
        { slotKey: toSlotKey(TOMORROW, '14:00'), date: TOMORROW, time: '14:00', status: 'booked' },
      ],
      blockedDates: [],
    }
  );
  assert.equal(bookedErrors.fullName, undefined);
  assert.equal(bookedErrors.whatsapp, undefined);
  assert.equal(bookedErrors.notes, undefined);
  assert.ok(bookedErrors.time);

  const validErrors = validateReservationInput(
    {
      fullName: 'Raka Pratama',
      whatsapp: '081234567890',
      instagram: '@rakapratama',
      serviceId: 'premium-package',
      date: TOMORROW,
      time: '15:00',
      notes: 'Tolong siapkan matte clay',
    },
    { now: FIXED_NOW, publicSlots: [], blockedDates: [] }
  );
  assert.deepEqual(validErrors, {});
});

test('generateBookingCode matches blueprint SNB pattern', () => {
  const code = generateBookingCode('2026-12-15', 12345);
  assert.match(code, /^SNB-\d{6}-[A-Z0-9]{4}$/);
});

test('sanitizeInstagram normalizes optional handle', () => {
  assert.equal(sanitizeInstagram('saannbi'), '@saannbi');
  assert.equal(sanitizeInstagram('@saannbi'), '@saannbi');
  assert.equal(sanitizeInstagram('   '), '');
});

test('buildAdminNotificationMessage matches exact 📌 RESERVASI BARU format', () => {
  const msg = buildAdminNotificationMessage({
    fullName: 'Budi Santoso',
    whatsapp: '081234567890',
    date: '2026-12-15',
    time: '15:00',
    serviceName: 'Haircut + Styling',
    notes: 'Mid skin fade rapi',
  });
  assert.ok(msg.startsWith('📌 RESERVASI BARU'));
  assert.ok(msg.includes('Nama: Budi Santoso'));
  assert.ok(msg.includes('WhatsApp: 081234567890'));
  assert.ok(msg.includes('Jam: 15:00 WITA'));
  assert.ok(msg.includes('Layanan: Haircut + Styling'));
  assert.ok(msg.includes('Catatan: Mid skin fade rapi'));
  assert.ok(msg.includes('Mohon segera konfirmasi pelanggan.'));
});

test('buildWhatsAppMessage and URL target admin 62895335648351', () => {
  const msg = buildWhatsAppMessage({
    fullName: 'Budi Santoso',
    whatsapp: '081234567890',
    serviceName: 'Haircut + Styling',
    date: '2026-12-15',
    time: '15:00',
    bookingCode: 'SNB-261215-ABCD',
  });
  assert.ok(msg.includes('Halo Kak @saannbi,'));
  assert.ok(msg.includes('Nama: Budi Santoso'));

  const url = buildWhatsAppUrl({
    fullName: 'Budi Santoso',
    whatsapp: '081234567890',
    serviceName: 'Haircut + Styling',
    date: '2026-12-15',
    time: '15:00',
  });
  assert.ok(url.startsWith('https://wa.me/62895335648351?text='));
});

test('computeBookingAnalytics calculates status counts, revenue excluding cancelled, and chart series', () => {
  const seed = createAdminSandboxSeed(TODAY);
  const stats = computeBookingAnalytics(seed.bookings, TODAY);
  assert.equal(stats.total, 7);
  assert.equal(stats.pending, 1);
  assert.equal(stats.confirmed, 2);
  assert.equal(stats.completed, 3);
  assert.equal(stats.cancelled, 1);
  assert.equal(stats.estimatedRevenue, 165000 + 110000 + 125000 + 95000 + 165000 + 125000);
  assert.equal(stats.weeklySeries.length, 7);
  assert.equal(stats.monthlySeries.length, 6);
});
