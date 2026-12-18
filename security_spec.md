# Security Specification – SAANBI BARBER RESERVATION

## 1. Data Invariants
1. **PII Isolation (Split Collection)**: Customer PII (`nama`, `whatsapp`, `instagram`, `catatan`) lives exclusively in `/reservations/{reservationId}` (and legacy `/bookings/{bookingId}`). Only verified admins (`isAdmin()`) may `get`, `list`, `update`, or `delete` `/reservations/{reservationId}` or `/bookings/{bookingId}`. Public schedule availability lives in `/public_slots/{slotKey}` with zero PII.
2. **Double-Booking Prevention & Atomicity**: Creating a customer reservation in `/reservations/{reservationId}` MUST occur atomically in a batch alongside creating `/public_slots/{slotKey}` (`existsAfter`), where `/public_slots/{slotKey}` must not already exist and `/blocked_dates/{date}` must not exist.
3. **Immutable & Server-Validated Timestamps**: `createdAt` must equal `request.time` on creation and never change on update. `updatedAt` must equal `request.time` on every write.
4. **Initial Status Lock**: Customer-created reservations MUST start with `status == 'Pending'`. Only `isAdmin()` may transition reservation statuses (`Pending`, `Confirmed`, `Cancelled`).
5. **Admin Verification**: `isAdmin()` requires `request.auth != null && request.auth.token.email_verified == true` and either matching the bootstrapped admin email (`pa4220254@gmail.com`) or an existing `/admins/{uid}` document.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated PII Scrape**: `GET /reservations/res_1` or `LIST /reservations` without admin credentials -> DENIED.
2. **Email Spoof (Unverified Admin Email)**: Token with `email: "pa4220254@gmail.com"` and `email_verified: false` attempting `LIST /reservations` -> DENIED.
3. **Shadow Field Injection on Reservation Create**: Payload including ghost key `isVip: true` -> DENIED by `keys().hasOnly(...)`.
4. **Status Escalation on Create**: Customer creating reservation with `status: "Confirmed"` -> DENIED.
5. **Orphan Reservation Without Slot Lock**: Creating `/reservations/res_orphan` without atomically creating `/public_slots/{slotKey}` -> DENIED by `existsAfter`.
6. **Double-Booking Existing Slot**: Creating `/bookings/bkg_dup` for a `slotKey` that already exists in `/public_slots` -> DENIED by `!exists(...)`.
7. **Booking on Blocked Date**: Creating a booking for a date existing in `/blocked_dates/{date}` -> DENIED by `!exists(...)`.
8. **Backdated Client Timestamp**: Creating booking with `createdAt: Timestamp(2020-01-01)` != `request.time` -> DENIED.
9. **ID Poisoning / Resource Exhaustion**: Writing to `/bookings/<200-char-invalid-id>` or sending `notes` > 300 chars -> DENIED by `isValidId()` and `.size() <= 300`.
10. **Non-Admin Date Blocking**: Anonymous or non-admin user attempting to write `/blocked_dates/2026-12-20` -> DENIED.
11. **Non-Admin Custom Slot Injection**: Anonymous or non-admin user attempting to write `/custom_slots/2026-12-20_22-00` -> DENIED.
12. **Self-Assigned Admin Escalation**: Authenticated user writing `/admins/{uid}` with `{ role: "admin" }` -> DENIED (`allow write: if false`).
