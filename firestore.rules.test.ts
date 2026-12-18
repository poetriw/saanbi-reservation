import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules starts with rules_version 2 and default-deny global safety net', () => {
  assert.match(rules, /^rules_version\s*=\s*'2';/);
  assert.ok(rules.includes('match /{document=**}'));
  assert.ok(rules.includes('allow read, write: if false;'));
});

test('every collection in firebase-blueprint.json has an explicit match block', () => {
  const paths = Object.keys(blueprint.firestore);
  for (const p of paths) {
    assert.ok(
      rules.includes(`match ${p}`),
      `Missing match block for blueprint path: ${p}`
    );
  }
});

test('PII collections /reservations and /bookings restrict get, list, update, delete strictly to verified isAdmin()', () => {
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  assert.ok(rules.includes('allow get: if isValidId(reservationId) && isAdmin();'));
  assert.ok(rules.includes('allow get: if isValidId(bookingId) && isAdmin();'));
  assert.ok(rules.includes('allow list: if isAdmin();'));
  assert.ok(rules.includes('allow delete: if isValidId(reservationId) && isAdmin();'));
  assert.ok(rules.includes('allow delete: if isValidId(bookingId) && isAdmin();'));
});

test('Dirty Dozen guards: status Pending on create, strict keys, atomicity, timestamps, slotKey match', () => {
  assert.ok(rules.includes("incoming().status == 'Pending'"));
  assert.ok(rules.includes('data.keys().hasAll(['));
  assert.ok(rules.includes('data.keys().hasOnly(['));
  assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/public_slots/$(incoming().slotKey))'));
  assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/reservations/$(incoming().bookingId))'));
  assert.ok(rules.includes('!exists(/databases/$(database)/documents/public_slots/$(incoming().slotKey))'));
  assert.ok(rules.includes('!exists(/databases/$(database)/documents/blocked_dates/$(incoming().tanggalReservasi))'));
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  assert.ok(rules.includes('data.slotKey[11:13] == data.time[0:2]'));
  assert.ok(rules.includes('allow list, create, update, delete: if false;'));
});
