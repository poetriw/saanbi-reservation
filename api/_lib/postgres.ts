import crypto from 'node:crypto';
import { Pool, type PoolConfig } from 'pg';

export type ServiceId =
  | 'delivery-haircut'
  | 'haircut-wash'
  | 'haircut-styling'
  | 'haircut-beard'
  | 'premium-package';

export type ReservationStatus = 'Pending' | 'Confirmed' | 'Cancelled';

export interface CanonicalService {
  id: ServiceId;
  name: string;
  price: number;
  durationMinutes: number;
}

export const CANONICAL_SERVICES: Record<ServiceId, CanonicalService> = {
  'delivery-haircut': {
    id: 'delivery-haircut',
    name: 'Delivery Haircut',
    price: 300000,
    durationMinutes: 90,
  },
  'haircut-wash': {
    id: 'haircut-wash',
    name: 'Haircut + Wash',
    price: 95000,
    durationMinutes: 50,
  },
  'haircut-styling': {
    id: 'haircut-styling',
    name: 'Haircut + Styling',
    price: 110000,
    durationMinutes: 60,
  },
  'haircut-beard': {
    id: 'haircut-beard',
    name: 'Haircut + Beard',
    price: 125000,
    durationMinutes: 60,
  },
  'premium-package': {
    id: 'premium-package',
    name: 'Premium Package',
    price: 165000,
    durationMinutes: 75,
  },
};

export interface PublicSlotDTO {
  slotKey: string;
  date: string;
  time: string;
  status: 'booked' | 'blocked';
  bookingId?: string;
  serviceId?: string;
}

export interface BlockedDateDTO {
  date: string;
  reason: string;
}

export interface CustomSlotDTO {
  slotKey: string;
  date: string;
  time: string;
}

export interface ReservationDTO {
  id: string;
  bookingCode: string;
  nama: string;
  whatsapp: string;
  tanggalReservasi: string;
  jamReservasi: string;
  layanan: string;
  catatan: string;
  status: ReservationStatus;
  slotKey: string;
  serviceId: ServiceId;
  price: number;
  durationMinutes: number;
  instagram: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CreatedBookingDTO {
  id: string;
  bookingCode: string;
  fullName: string;
  whatsapp: string;
  instagram: string;
  serviceId: ServiceId;
  serviceName: string;
  price: number;
  durationMinutes: number;
  date: string;
  time: string;
  slotKey: string;
  notes: string;
  status: ReservationStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CreateReservationInput {
  fullName: string;
  whatsapp: string;
  instagram?: string;
  serviceId: string;
  date: string;
  time: string;
  notes: string;
}

export class DatabaseNotConfiguredError extends Error {
  readonly code = 'DB_UNCONFIGURED';
  constructor() {
    super(
      'Database PostgreSQL belum terhubung. Atur POSTGRES_URL atau DATABASE_URL pada environment server.'
    );
    this.name = 'DatabaseNotConfiguredError';
  }
}

export class ValidationError extends Error {
  readonly code = 'VALIDATION_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class BookingConflictError extends Error {
  readonly code = 'SLOT_CONFLICT';
  constructor(message: string) {
    super(message);
    this.name = 'BookingConflictError';
  }
}

export class NotFoundError extends Error {
  readonly code = 'NOT_FOUND';
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export function getPostgresConnectionString(): string {
  return (
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ''
  ).trim();
}

export function isDatabaseConfigured(): boolean {
  return getPostgresConnectionString().length > 0;
}

function buildPoolConfig(connectionString: string): PoolConfig {
  let useSsl = true;
  try {
    const parsed = new URL(connectionString);
    const hostname = parsed.hostname.toLowerCase();
    const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
    const isLocal =
      hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

    if (sslMode === 'disable') {
      useSsl = false;
    } else if (isLocal && sslMode !== 'require' && sslMode !== 'verify-full') {
      useSsl = false;
    }
  } catch {
    useSsl = true;
  }

  return {
    connectionString,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

const globalForPg = globalThis as typeof globalThis & {
  __saanbiPgPool?: Pool;
  __saanbiPgConnStr?: string;
  __saanbiPgSchemaPromise?: Promise<void>;
};

export function getPgPool(): Pool {
  const connStr = getPostgresConnectionString();
  if (!connStr) {
    throw new DatabaseNotConfiguredError();
  }

  if (globalForPg.__saanbiPgPool && globalForPg.__saanbiPgConnStr === connStr) {
    return globalForPg.__saanbiPgPool;
  }

  const pool = new Pool(buildPoolConfig(connStr));
  globalForPg.__saanbiPgPool = pool;
  globalForPg.__saanbiPgConnStr = connStr;
  globalForPg.__saanbiPgSchemaPromise = undefined;
  return pool;
}

export async function ensureSchema(): Promise<Pool> {
  const pool = getPgPool();
  if (!globalForPg.__saanbiPgSchemaPromise) {
    globalForPg.__saanbiPgSchemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS reservations (
          id TEXT PRIMARY KEY,
          booking_code TEXT UNIQUE NOT NULL,
          nama TEXT NOT NULL,
          whatsapp TEXT NOT NULL,
          tanggal_reservasi TEXT NOT NULL,
          jam_reservasi TEXT NOT NULL,
          layanan TEXT NOT NULL,
          catatan TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Confirmed', 'Cancelled')),
          slot_key TEXT NOT NULL,
          service_id TEXT NOT NULL,
          price INTEGER NOT NULL,
          duration_minutes INTEGER NOT NULL,
          instagram TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS reservations_created_at_idx
        ON reservations (created_at DESC);
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS reservations_date_time_idx
        ON reservations (tanggal_reservasi, jam_reservasi);
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS public_slots (
          slot_key TEXT PRIMARY KEY,
          date TEXT NOT NULL,
          time TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('booked', 'blocked')),
          booking_id TEXT,
          service_id TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS blocked_dates (
          date TEXT PRIMARY KEY,
          reason TEXT NOT NULL DEFAULT 'Jadwal tidak tersedia',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS custom_slots (
          slot_key TEXT PRIMARY KEY,
          date TEXT NOT NULL,
          time TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((err) => {
      globalForPg.__saanbiPgSchemaPromise = undefined;
      throw err;
    });
  }

  await globalForPg.__saanbiPgSchemaPromise;
  return pool;
}

export function normalizeWhatsappServer(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('628')) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidIndonesianWhatsApp(raw: string): boolean {
  const compact = raw.replace(/[\s\-()]/g, '');
  return /^(08|\+?628)\d{7,13}$/.test(compact);
}

export function sanitizeInstagramServer(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._@]/g, '').slice(0, 40);
  if (!cleaned) return '';
  return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
}

export function toSlotKeyServer(date: string, time: string): string {
  return `${date}_${time.replace(':', '-')}`;
}

export function generateBookingCodeServer(dateIso: string): string {
  const compact = dateIso.replace(/-/g, '').slice(2); // YYMMDD
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SNB-${compact}-${suffix}`;
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && val.length > 0) {
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? val : parsed.toISOString();
  }
  return new Date().toISOString();
}

function isServiceId(value: string): value is ServiceId {
  return Object.prototype.hasOwnProperty.call(CANONICAL_SERVICES, value);
}

function mapReservationRow(row: Record<string, unknown>): ReservationDTO {
  const rawStatus = String(row.status ?? 'Pending');
  const status: ReservationStatus =
    rawStatus === 'Confirmed' || rawStatus === 'Cancelled' ? rawStatus : 'Pending';
  const rawServiceId = String(row.service_id ?? 'haircut-wash');
  const serviceId: ServiceId = isServiceId(rawServiceId) ? rawServiceId : 'haircut-wash';

  return {
    id: String(row.id ?? ''),
    bookingCode: String(row.booking_code ?? ''),
    nama: String(row.nama ?? ''),
    whatsapp: String(row.whatsapp ?? ''),
    tanggalReservasi: String(row.tanggal_reservasi ?? ''),
    jamReservasi: String(row.jam_reservasi ?? ''),
    layanan: String(row.layanan ?? ''),
    catatan: String(row.catatan ?? ''),
    status,
    slotKey: String(row.slot_key ?? ''),
    serviceId,
    price: Number(row.price ?? CANONICAL_SERVICES[serviceId].price),
    durationMinutes: Number(
      row.duration_minutes ?? CANONICAL_SERVICES[serviceId].durationMinutes
    ),
    instagram: String(row.instagram ?? ''),
    createdAtIso: toIsoString(row.created_at),
    updatedAtIso: toIsoString(row.updated_at),
  };
}

export function validateReservationPayload(input: CreateReservationInput): {
  fullName: string;
  whatsapp: string;
  instagram: string;
  service: CanonicalService;
  date: string;
  time: string;
  notes: string;
  slotKey: string;
} {
  const fullName = typeof input.fullName === 'string' ? input.fullName.trim().slice(0, 80) : '';
  const rawWa = typeof input.whatsapp === 'string' ? input.whatsapp.trim().slice(0, 24) : '';
  const rawIg = typeof input.instagram === 'string' ? input.instagram : '';
  const rawServiceId = typeof input.serviceId === 'string' ? input.serviceId.trim() : '';
  const date = typeof input.date === 'string' ? input.date.trim() : '';
  const time = typeof input.time === 'string' ? input.time.trim() : '';
  const notes = typeof input.notes === 'string' ? input.notes.trim().slice(0, 300) : '';

  if (fullName.length < 2) {
    throw new ValidationError('Nama pelanggan wajib diisi minimal 2 karakter.');
  }
  if (!isValidIndonesianWhatsApp(rawWa)) {
    throw new ValidationError('Nomor WhatsApp Indonesia tidak valid.');
  }
  if (!isServiceId(rawServiceId)) {
    throw new ValidationError('Pilihan layanan tidak valid.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ValidationError('Format tanggal reservasi tidak valid.');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new ValidationError('Format jam reservasi tidak valid.');
  }
  if (notes.length < 2) {
    throw new ValidationError('Catatan tambahan wajib diisi minimal 2 karakter.');
  }

  return {
    fullName,
    whatsapp: normalizeWhatsappServer(rawWa),
    instagram: sanitizeInstagramServer(rawIg),
    service: CANONICAL_SERVICES[rawServiceId],
    date,
    time,
    notes,
    slotKey: toSlotKeyServer(date, time),
  };
}

export async function getPublicSchedulePg(): Promise<{
  publicSlots: PublicSlotDTO[];
  blockedDates: BlockedDateDTO[];
  customSlots: CustomSlotDTO[];
}> {
  const pool = await ensureSchema();

  const [slotsRes, blockedRes, customRes] = await Promise.all([
    pool.query(
      `SELECT slot_key, date, time, status, booking_id, service_id
       FROM public_slots
       ORDER BY date ASC, time ASC
       LIMIT 500`
    ),
    pool.query(
      `SELECT date, reason
       FROM blocked_dates
       ORDER BY date ASC
       LIMIT 200`
    ),
    pool.query(
      `SELECT slot_key, date, time
       FROM custom_slots
       ORDER BY slot_key ASC
       LIMIT 200`
    ),
  ]);

  return {
    publicSlots: slotsRes.rows.map((r) => ({
      slotKey: String(r.slot_key),
      date: String(r.date),
      time: String(r.time),
      status: r.status === 'blocked' ? 'blocked' : 'booked',
      bookingId: typeof r.booking_id === 'string' ? r.booking_id : undefined,
      serviceId: typeof r.service_id === 'string' ? r.service_id : undefined,
    })),
    blockedDates: blockedRes.rows.map((r) => ({
      date: String(r.date),
      reason: String(r.reason ?? 'Jadwal tidak tersedia'),
    })),
    customSlots: customRes.rows.map((r) => ({
      slotKey: String(r.slot_key),
      date: String(r.date),
      time: String(r.time),
    })),
  };
}

export async function createAtomicReservationPg(
  input: CreateReservationInput
): Promise<CreatedBookingDTO> {
  const valid = validateReservationPayload(input);
  const pool = await ensureSchema();
  const client = await pool.connect();

  const bookingCode = generateBookingCodeServer(valid.date);
  const reservationId = `res_${valid.slotKey}_${bookingCode.slice(-4).toLowerCase()}_${crypto
    .randomBytes(2)
    .toString('hex')}`;

  try {
    await client.query('BEGIN');

    const blockedCheck = await client.query(
      'SELECT date, reason FROM blocked_dates WHERE date = $1 LIMIT 1',
      [valid.date]
    );
    if (blockedCheck.rowCount && blockedCheck.rowCount > 0) {
      throw new BookingConflictError(
        `Tanggal ${valid.date} sedang ditutup (${String(
          blockedCheck.rows[0]?.reason || 'Libur'
        )}).`
      );
    }

    const slotLock = await client.query(
      `INSERT INTO public_slots (slot_key, date, time, status, booking_id, service_id, updated_at)
       VALUES ($1, $2, $3, 'booked', $4, $5, NOW())
       ON CONFLICT (slot_key) DO NOTHING
       RETURNING slot_key`,
      [valid.slotKey, valid.date, valid.time, reservationId, valid.service.id]
    );

    if (!slotLock.rowCount || slotLock.rowCount === 0) {
      throw new BookingConflictError(
        'Slot jam tersebut baru saja terisi atau diblokir. Silakan pilih jam lain.'
      );
    }

    const inserted = await client.query(
      `INSERT INTO reservations (
        id, booking_code, nama, whatsapp, tanggal_reservasi, jam_reservasi,
        layanan, catatan, status, slot_key, service_id, price, duration_minutes,
        instagram, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, 'Pending', $9, $10, $11, $12,
        $13, NOW(), NOW()
      )
      RETURNING *`,
      [
        reservationId,
        bookingCode,
        valid.fullName,
        valid.whatsapp,
        valid.date,
        valid.time,
        valid.service.name,
        valid.notes,
        valid.slotKey,
        valid.service.id,
        valid.service.price,
        valid.service.durationMinutes,
        valid.instagram,
      ]
    );

    await client.query('COMMIT');
    const row = inserted.rows[0] as Record<string, unknown>;

    return {
      id: reservationId,
      bookingCode,
      fullName: valid.fullName,
      whatsapp: valid.whatsapp,
      instagram: valid.instagram,
      serviceId: valid.service.id,
      serviceName: valid.service.name,
      price: valid.service.price,
      durationMinutes: valid.service.durationMinutes,
      date: valid.date,
      time: valid.time,
      slotKey: valid.slotKey,
      notes: valid.notes,
      status: 'Pending',
      createdAtIso: toIsoString(row.created_at),
      updatedAtIso: toIsoString(row.updated_at),
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listReservationsPg(): Promise<ReservationDTO[]> {
  const pool = await ensureSchema();
  const result = await pool.query(
    `SELECT *
     FROM reservations
     ORDER BY created_at DESC
     LIMIT 500`
  );
  return result.rows.map((r) => mapReservationRow(r as Record<string, unknown>));
}

export async function updateReservationStatusPg(
  id: string,
  nextStatus: ReservationStatus
): Promise<ReservationDTO> {
  const cleanId = id.trim();
  if (!cleanId) {
    throw new ValidationError('ID reservasi wajib diisi.');
  }
  if (nextStatus !== 'Pending' && nextStatus !== 'Confirmed' && nextStatus !== 'Cancelled') {
    throw new ValidationError('Status reservasi tidak valid.');
  }

  const pool = await ensureSchema();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query(
      'SELECT * FROM reservations WHERE id = $1 FOR UPDATE',
      [cleanId]
    );
    if (!existingRes.rowCount || existingRes.rowCount === 0) {
      throw new NotFoundError('Data reservasi tidak ditemukan.');
    }

    const existing = mapReservationRow(existingRes.rows[0] as Record<string, unknown>);
    const slotKey =
      existing.slotKey ||
      toSlotKeyServer(existing.tanggalReservasi, existing.jamReservasi.slice(0, 5));

    if (nextStatus === 'Cancelled') {
      await client.query(
        'DELETE FROM public_slots WHERE slot_key = $1 AND booking_id = $2',
        [slotKey, existing.id]
      );
    } else if (existing.status === 'Cancelled') {
      const restore = await client.query(
        `INSERT INTO public_slots (slot_key, date, time, status, booking_id, service_id, updated_at)
         VALUES ($1, $2, $3, 'booked', $4, $5, NOW())
         ON CONFLICT (slot_key) DO NOTHING
         RETURNING slot_key`,
        [
          slotKey,
          existing.tanggalReservasi,
          existing.jamReservasi.slice(0, 5),
          existing.id,
          existing.serviceId,
        ]
      );
      if (!restore.rowCount || restore.rowCount === 0) {
        throw new BookingConflictError(
          'Slot jam ini sudah diisi reservasi lain atau diblokir, sehingga reservasi tidak dapat diaktifkan kembali.'
        );
      }
    }

    const updatedRes = await client.query(
      `UPDATE reservations
       SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [nextStatus, cleanId]
    );

    await client.query('COMMIT');
    return mapReservationRow(updatedRes.rows[0] as Record<string, unknown>);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteReservationPg(id: string): Promise<void> {
  const cleanId = id.trim();
  if (!cleanId) {
    throw new ValidationError('ID reservasi wajib diisi.');
  }

  const pool = await ensureSchema();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query(
      'SELECT id, slot_key FROM reservations WHERE id = $1 FOR UPDATE',
      [cleanId]
    );
    if (!existingRes.rowCount || existingRes.rowCount === 0) {
      throw new NotFoundError('Data reservasi tidak ditemukan.');
    }

    const slotKey = String(existingRes.rows[0].slot_key ?? '');
    if (slotKey) {
      await client.query(
        'DELETE FROM public_slots WHERE slot_key = $1 AND booking_id = $2',
        [slotKey, cleanId]
      );
    }

    await client.query('DELETE FROM reservations WHERE id = $1', [cleanId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
