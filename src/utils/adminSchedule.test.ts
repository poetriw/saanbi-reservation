import test from 'node:test';
import assert from 'node:assert/strict';
import type { FirestoreReservationRecord } from '../lib/firestoreService';
import {
  filterReservations,
  formatReservationTimestamp,
  groupReservationsByDateAndTime,
} from './adminSchedule';

const SAMPLE_ROWS: FirestoreReservationRecord[] = [
  {
    id: 'res_1',
    bookingCode: 'SNB-261218-A1B2',
    nama: 'Raka Pratama',
    whatsapp: '081234567890',
    tanggalReservasi: '2026-12-19',
    jamReservasi: '16:00',
    layanan: 'Haircut + Styling',
    catatan: 'Mid skin fade tipis',
    status: 'Pending',
    slotKey: '2026-12-19_16-00',
    serviceId: 'haircut-styling',
    price: 110000,
    durationMinutes: 60,
    instagram: '@rakapratama',
    createdAtIso: '2026-12-18T08:15:00.000Z',
    updatedAtIso: '2026-12-18T08:15:00.000Z',
  },
  {
    id: 'res_2',
    bookingCode: 'SNB-261218-C3D4',
    nama: 'Dimas Aditya',
    whatsapp: '085700112233',
    tanggalReservasi: '2026-12-18',
    jamReservasi: '13:00',
    layanan: 'Premium Package',
    catatan: 'Crop texture',
    status: 'Confirmed',
    slotKey: '2026-12-18_13-00',
    serviceId: 'premium-package',
    price: 165000,
    durationMinutes: 75,
    instagram: '',
    createdAtIso: '2026-12-18T07:00:00.000Z',
    updatedAtIso: '2026-12-18T07:05:00.000Z',
  },
  {
    id: 'res_3',
    bookingCode: 'SNB-261218-E5F6',
    nama: 'Bagas Mahendra',
    whatsapp: '081399887766',
    tanggalReservasi: '2026-12-18',
    jamReservasi: '11:00 WITA',
    layanan: 'Haircut',
    catatan: 'Batal keluar kota',
    status: 'Cancelled',
    slotKey: '2026-12-18_11-00',
    serviceId: 'haircut',
    price: 75000,
    durationMinutes: 45,
    instagram: '',
    createdAtIso: '2026-12-17T10:00:00.000Z',
    updatedAtIso: '2026-12-17T11:00:00.000Z',
  },
  {
    id: 'res_4',
    bookingCode: 'SNB-261216-G7H8',
    nama: 'Farhan Nugroho',
    whatsapp: '081900223344',
    tanggalReservasi: '2026-12-16',
    jamReservasi: '15:00',
    layanan: 'Haircut + Beard',
    catatan: 'Low taper',
    status: 'Confirmed',
    slotKey: '2026-12-16_15-00',
    serviceId: 'haircut-beard',
    price: 125000,
    durationMinutes: 60,
    instagram: '',
    createdAtIso: '2026-12-15T09:00:00.000Z',
    updatedAtIso: '2026-12-15T09:30:00.000Z',
  },
];

test('filterReservations filters by status, date, and search query', () => {
  const byStatus = filterReservations(SAMPLE_ROWS, {
    searchQuery: '',
    statusFilter: 'Confirmed',
    dateFilter: '',
  });
  assert.deepEqual(
    byStatus.map((r) => r.id),
    ['res_2', 'res_4']
  );

  const byDate = filterReservations(SAMPLE_ROWS, {
    searchQuery: '',
    statusFilter: 'ALL',
    dateFilter: '2026-12-18',
  });
  assert.deepEqual(
    byDate.map((r) => r.id),
    ['res_2', 'res_3']
  );

  const bySearchNotes = filterReservations(SAMPLE_ROWS, {
    searchQuery: 'skin fade',
    statusFilter: 'ALL',
    dateFilter: '',
  });
  assert.deepEqual(
    bySearchNotes.map((r) => r.id),
    ['res_1']
  );
});

test('groupReservationsByDateAndTime puts today/upcoming ascending before past descending, and sorts slots ascending', () => {
  const grouped = groupReservationsByDateAndTime(SAMPLE_ROWS, '2026-12-18');
  assert.deepEqual(
    grouped.map((g) => g.date),
    ['2026-12-18', '2026-12-19', '2026-12-16']
  );

  const todayGroup = grouped[0];
  assert.equal(todayGroup.totalCount, 2);
  assert.equal(todayGroup.activeCount, 1);
  assert.deepEqual(
    todayGroup.slots.map((s) => s.time),
    ['11:00', '13:00']
  );
  assert.equal(todayGroup.slots[0].hasActiveBooking, false);
  assert.equal(todayGroup.slots[1].hasActiveBooking, true);
});

test('formatReservationTimestamp handles valid and invalid strings safely', () => {
  assert.equal(formatReservationTimestamp(''), '-');
  assert.equal(formatReservationTimestamp('not-a-date'), 'not-a-date');
  const formatted = formatReservationTimestamp('2026-12-18T08:15:00.000Z');
  assert.ok(formatted.includes('2026'));
});
