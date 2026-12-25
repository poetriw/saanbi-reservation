import crypto from 'node:crypto';
import { Pool, type PoolConfig } from 'pg';

export type ServiceId = string;

export type ReservationStatus = 'Pending' | 'Confirmed' | 'Cancelled';

export type ServiceTier = 'primary' | 'combo';

export interface ServiceDTO {
  id: ServiceId;
  name: string;
  subtitle: string;
  price: number;
  durationMinutes: number;
  description: string;
  includes: string[];
  tier: ServiceTier;
  sortOrder: number;
}

export const DEFAULT_SEED_SERVICES: ServiceDTO[] = [
  {
    id: 'haircut-wash',
    name: 'Haircut + Wash',
    subtitle: 'Cut & Scalp Refresh',
    price: 95000,
    durationMinutes: 50,
    description:
      'Potongan presisi dilanjutkan keramas menyegarkan dengan pijat kulit kepala ringan.',
    includes: [
      'Konsultasi bentuk kepala & arah tumbuh',
      'Precision haircut oleh @saannbi',
      'Keramas menyeluruh & pijat kulit kepala',
      'Aplikasi hair tonic penyegar kulit kepala',
      'Pengeringan blow-dry rapi siap beraktivitas',
    ],
    tier: 'primary',
    sortOrder: 1,
  },
  {
    id: 'haircut-styling',
    name: 'Haircut + Wash + Styling',
    subtitle: 'Cut, Wash & Signature Styling',
    price: 165000,
    durationMinutes: 60,
    description:
      'Potongan presisi, keramas menyegarkan, blow-dry tekstur terarah, dan styling produk premium.',
    includes: [
      'Konsultasi gaya editorial & arah tumbuh rambut',
      'Precision scissor & fade haircut oleh @saannbi',
      'Keramas menyeluruh & pijat kulit kepala',
      'Directional blow-dry membentuk volume & tekstur',
      'Matte clay atau water-based pomade premium',
    ],
    tier: 'primary',
    sortOrder: 2,
  },
  {
    id: 'delivery-haircut',
    name: 'Home Service',
    subtitle: 'Delivery Haircut Makassar',
    price: 500000,
    durationMinutes: 90,
    description:
      'Sesi potong rambut VIP langsung di rumah, hotel, atau kantor Anda bersama Sanbi Takdir.',
    includes: [
      'Kunjungan privat ke lokasi area Makassar',
      'Peralatan barber profesional & steril lengkap',
      'Full consultation & precision signature cut',
      'Hair styling matte clay / pomade premium',
      'Prioritas jadwal fleksibel hingga 90 menit',
    ],
    tier: 'primary',
    sortOrder: 3,
  },
  {
    id: 'haircut-beard',
    name: 'Haircut + Beard',
    subtitle: 'Cut & Beard Sculpting',
    price: 125000,
    durationMinutes: 60,
    description:
      'Perpaduan potongan rambut presisi dan perapian jenggot simetris dengan handuk hangat.',
    includes: [
      'Konsultasi proporsi rambut & rahang',
      'Precision fade / taper haircut lengkap',
      'Beard sculpting & garis pipi razor presisi',
      'Ritual handuk hangat (warm towel) relaksasi',
      'Finishing beard oil & hairline detailing',
    ],
    tier: 'combo',
    sortOrder: 4,
  },
  {
    id: 'premium-package',
    name: 'Premium Package',
    subtitle: 'Complete Grooming Ritual',
    price: 165000,
    durationMinutes: 75,
    description:
      'Pengalaman grooming terlengkap bersama Kapster SANBI untuk tampilan maksimal tanpa kompromi.',
    includes: [
      'Full consultation & precision signature cut',
      'Invigorating hair wash & pijat kulit kepala',
      'Relaxing hot towel ritual & face refresh',
      'Beard trim sculpting & razor detailing',
      'Signature blow-dry & premium product finish',
    ],
    tier: 'combo',
    sortOrder: 5,
  },
];

// Kept exported for backward compatibility with unit tests and fallbacks
export const CANONICAL_SERVICES: Record<string, { id: string; name: string; price: number; durationMinutes: number }> =
  Object.fromEntries(
    DEFAULT_SEED_SERVICES.map((svc) => [
      svc.id,
      {
        id: svc.id,
        name: svc.name,
        price: svc.price,
        durationMinutes: svc.durationMinutes,
      },
    ])
  );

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

export interface UpsertServiceInput {
  name: string;
  subtitle?: string;
  price: number;
  durationMinutes: number;
  description?: string;
  includes?: string[];
  tier?: ServiceTier;
  sortOrder?: number;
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
      await pool.query(`
        CREATE TABLE IF NOT EXISTS services (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          subtitle TEXT NOT NULL DEFAULT '',
          price INTEGER NOT NULL CHECK (price >= 0),
          duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 5 AND duration_minutes <= 480),
          description TEXT NOT NULL DEFAULT '',
          includes TEXT[] NOT NULL DEFAULT '{}',
          tier TEXT NOT NULL DEFAULT 'primary' CHECK (tier IN ('primary', 'combo')),
          sort_order INTEGER NOT NULL DEFAULT 0,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      // Seed default services strictly ONCE (so deleted services never reappear)
      const seededCheck = await pool.query(
        `SELECT value FROM app_settings WHERE key = 'services_seeded' LIMIT 1`
      );
      if (!seededCheck.rowCount || seededCheck.rowCount === 0) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const lockCheck = await client.query(
            `INSERT INTO app_settings (key, value, updated_at)
             VALUES ('services_seeded', 'true', NOW())
             ON CONFLICT (key) DO NOTHING
             RETURNING key`
          );
          if (lockCheck.rowCount && lockCheck.rowCount > 0) {
            const countRes = await client.query('SELECT COUNT(*)::int AS cnt FROM services');
            const existingCount = Number(countRes.rows[0]?.cnt ?? 0);
            if (existingCount === 0) {
              for (const svc of DEFAULT_SEED_SERVICES) {
                await client.query(
                  `INSERT INTO services (id, name, subtitle, price, duration_minutes, description, includes, tier, sort_order, updated_at)
                   VALUES ($1, $2, $3, $4, $5, $6, $7::text[], $8, $9, NOW())
                   ON CONFLICT (id) DO NOTHING`,
                  [
                    svc.id,
                    svc.name,
                    svc.subtitle,
                    svc.price,
                    svc.durationMinutes,
                    svc.description,
                    svc.includes,
                    svc.tier,
                    svc.sortOrder,
                  ]
                );
              }
            }
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      }

      // One-time idempotent migration for revised service prices, names & primary tiers (Dec 2026)
      const v2MigrationCheck = await pool.query(
        `SELECT value FROM app_settings WHERE key = 'services_updated_v2_2026_12' LIMIT 1`
      );
      if (!v2MigrationCheck.rowCount || v2MigrationCheck.rowCount === 0) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const lockCheck = await client.query(
            `INSERT INTO app_settings (key, value, updated_at)
             VALUES ('services_updated_v2_2026_12', 'true', NOW())
             ON CONFLICT (key) DO NOTHING
             RETURNING key`
          );
          if (lockCheck.rowCount && lockCheck.rowCount > 0) {
            const stylingSeed = DEFAULT_SEED_SERVICES.find((s) => s.id === 'haircut-styling');
            if (stylingSeed) {
              await client.query(
                `UPDATE services
                 SET name = $2, subtitle = $3, price = $4, duration_minutes = $5,
                     description = $6, includes = $7::text[], tier = $8, sort_order = $9,
                     updated_at = NOW()
                 WHERE id = $1`,
                [
                  stylingSeed.id,
                  stylingSeed.name,
                  stylingSeed.subtitle,
                  stylingSeed.price,
                  stylingSeed.durationMinutes,
                  stylingSeed.description,
                  stylingSeed.includes,
                  stylingSeed.tier,
                  stylingSeed.sortOrder,
                ]
              );
            }
            const homeSeed = DEFAULT_SEED_SERVICES.find((s) => s.id === 'delivery-haircut');
            if (homeSeed) {
              await client.query(
                `UPDATE services
                 SET name = $2, subtitle = $3, price = $4, duration_minutes = $5,
                     description = $6, includes = $7::text[], tier = $8, sort_order = $9,
                     updated_at = NOW()
                 WHERE id = $1`,
                [
                  homeSeed.id,
                  homeSeed.name,
                  homeSeed.subtitle,
                  homeSeed.price,
                  homeSeed.durationMinutes,
                  homeSeed.description,
                  homeSeed.includes,
                  homeSeed.tier,
                  homeSeed.sortOrder,
                ]
              );
            }
            const premiumSeed = DEFAULT_SEED_SERVICES.find((s) => s.id === 'premium-package');
            if (premiumSeed) {
              await client.query(
                `UPDATE services
                 SET description = $2, tier = $3, sort_order = $4, updated_at = NOW()
                 WHERE id = $1`,
                [premiumSeed.id, premiumSeed.description, premiumSeed.tier, premiumSeed.sortOrder]
              );
            }
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      }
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

export function slugifyServiceId(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `layanan-${crypto.randomBytes(2).toString('hex')}`;
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && val.length > 0) {
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? val : parsed.toISOString();
  }
  return new Date().toISOString();
}

function mapServiceRow(row: Record<string, unknown>): ServiceDTO {
  const includesRaw = Array.isArray(row.includes) ? row.includes : [];
  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    subtitle: String(row.subtitle ?? ''),
    price: Number(row.price ?? 0),
    durationMinutes: Number(row.duration_minutes ?? 45),
    description: String(row.description ?? ''),
    includes: includesRaw.map((item) => String(item)).filter((item) => item.trim().length > 0),
    tier: row.tier === 'combo' ? 'combo' : 'primary',
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapReservationRow(row: Record<string, unknown>): ReservationDTO {
  const rawStatus = String(row.status ?? 'Pending');
  const status: ReservationStatus =
    rawStatus === 'Confirmed' || rawStatus === 'Cancelled' ? rawStatus : 'Pending';
  const serviceId = String(row.service_id ?? 'haircut-wash');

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
    price: Number(row.price ?? 0),
    durationMinutes: Number(row.duration_minutes ?? 45),
    instagram: String(row.instagram ?? ''),
    createdAtIso: toIsoString(row.created_at),
    updatedAtIso: toIsoString(row.updated_at),
  };
}

export function validateServicePayload(input: UpsertServiceInput): {
  name: string;
  subtitle: string;
  price: number;
  durationMinutes: number;
  description: string;
  includes: string[];
  tier: ServiceTier;
  sortOrder?: number;
} {
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
  const subtitle = typeof input.subtitle === 'string' ? input.subtitle.trim().slice(0, 80) : '';
  const description =
    typeof input.description === 'string' ? input.description.trim().slice(0, 300) : '';
  const price = Number(input.price);
  const durationMinutes = Number(input.durationMinutes);
  const tier: ServiceTier = input.tier === 'combo' ? 'combo' : 'primary';

  if (name.length < 2) {
    throw new ValidationError('Nama layanan wajib diisi minimal 2 karakter.');
  }
  if (!Number.isFinite(price) || !Number.isInteger(price) || price < 0 || price > 10_000_000) {
    throw new ValidationError('Harga layanan harus berupa angka bulat antara 0 hingga 10.000.000.');
  }
  if (
    !Number.isFinite(durationMinutes) ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 5 ||
    durationMinutes > 480
  ) {
    throw new ValidationError('Durasi layanan harus antara 5 hingga 480 menit.');
  }

  const rawIncludes = Array.isArray(input.includes) ? input.includes : [];
  const includes = rawIncludes
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, 120) : ''))
    .filter((item) => item.length > 0)
    .slice(0, 8);

  const sortOrder =
    typeof input.sortOrder === 'number' && Number.isInteger(input.sortOrder)
      ? Math.max(0, Math.min(999, input.sortOrder))
      : undefined;

  return { name, subtitle, price, durationMinutes, description, includes, tier, sortOrder };
}

export function validateDateAndTime(date: string, time: string): { date: string; time: string; slotKey: string } {
  const cleanDate = typeof date === 'string' ? date.trim() : '';
  const cleanTime = typeof time === 'string' ? time.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new ValidationError('Format tanggal tidak valid (gunakan YYYY-MM-DD).');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cleanTime)) {
    throw new ValidationError('Format jam tidak valid (gunakan HH:MM).');
  }
  return { date: cleanDate, time: cleanTime, slotKey: toSlotKeyServer(cleanDate, cleanTime) };
}

export function validateReservationPayload(
  input: CreateReservationInput,
  availableServices?: ServiceDTO[]
): {
  fullName: string;
  whatsapp: string;
  instagram: string;
  service: { id: string; name: string; price: number; durationMinutes: number };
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

  const catalog = availableServices
    ? availableServices.find((s) => s.id === rawServiceId)
    : CANONICAL_SERVICES[rawServiceId];
  if (!catalog) {
    throw new ValidationError('Pilihan layanan tidak valid atau sudah dihapus.');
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
    service: {
      id: catalog.id,
      name: catalog.name,
      price: catalog.price,
      durationMinutes: catalog.durationMinutes,
    },
    date,
    time,
    notes,
    slotKey: toSlotKeyServer(date, time),
  };
}

export async function listServicesPg(): Promise<ServiceDTO[]> {
  const pool = await ensureSchema();
  const result = await pool.query(
    `SELECT id, name, subtitle, price, duration_minutes, description, includes, tier, sort_order
     FROM services
     ORDER BY sort_order ASC, name ASC`
  );
  return result.rows.map((r) => mapServiceRow(r as Record<string, unknown>));
}

export async function createServicePg(input: UpsertServiceInput): Promise<ServiceDTO> {
  const valid = validateServicePayload(input);
  const pool = await ensureSchema();

  let id = slugifyServiceId(valid.name);
  const existing = await pool.query('SELECT id FROM services WHERE id = $1 LIMIT 1', [id]);
  if (existing.rowCount && existing.rowCount > 0) {
    id = `${id}-${crypto.randomBytes(2).toString('hex')}`;
  }

  const maxSortRes = await pool.query('SELECT COALESCE(MAX(sort_order), 0)::int AS max_sort FROM services');
  const sortOrder = valid.sortOrder ?? Number(maxSortRes.rows[0]?.max_sort ?? 0) + 1;

  const inserted = await pool.query(
    `INSERT INTO services (id, name, subtitle, price, duration_minutes, description, includes, tier, sort_order, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::text[], $8, $9, NOW())
     RETURNING id, name, subtitle, price, duration_minutes, description, includes, tier, sort_order`,
    [
      id,
      valid.name,
      valid.subtitle,
      valid.price,
      valid.durationMinutes,
      valid.description,
      valid.includes,
      valid.tier,
      sortOrder,
    ]
  );

  return mapServiceRow(inserted.rows[0] as Record<string, unknown>);
}

export async function updateServicePg(
  id: string,
  input: UpsertServiceInput
): Promise<ServiceDTO> {
  const cleanId = id.trim();
  if (!cleanId) {
    throw new ValidationError('ID layanan wajib diisi.');
  }
  const valid = validateServicePayload(input);
  const pool = await ensureSchema();

  const updated =
    valid.sortOrder !== undefined
      ? await pool.query(
          `UPDATE services
           SET name = $1, subtitle = $2, price = $3, duration_minutes = $4,
               description = $5, includes = $6::text[], tier = $7, sort_order = $8, updated_at = NOW()
           WHERE id = $9
           RETURNING id, name, subtitle, price, duration_minutes, description, includes, tier, sort_order`,
          [
            valid.name,
            valid.subtitle,
            valid.price,
            valid.durationMinutes,
            valid.description,
            valid.includes,
            valid.tier,
            valid.sortOrder,
            cleanId,
          ]
        )
      : await pool.query(
          `UPDATE services
           SET name = $1, subtitle = $2, price = $3, duration_minutes = $4,
               description = $5, includes = $6::text[], tier = $7, updated_at = NOW()
           WHERE id = $8
           RETURNING id, name, subtitle, price, duration_minutes, description, includes, tier, sort_order`,
          [
            valid.name,
            valid.subtitle,
            valid.price,
            valid.durationMinutes,
            valid.description,
            valid.includes,
            valid.tier,
            cleanId,
          ]
        );

  if (!updated.rowCount || updated.rowCount === 0) {
    throw new NotFoundError('Layanan tidak ditemukan.');
  }

  return mapServiceRow(updated.rows[0] as Record<string, unknown>);
}

export async function deleteServicePg(id: string): Promise<void> {
  const cleanId = id.trim();
  if (!cleanId) {
    throw new ValidationError('ID layanan wajib diisi.');
  }
  const pool = await ensureSchema();
  const deleted = await pool.query('DELETE FROM services WHERE id = $1 RETURNING id', [cleanId]);
  if (!deleted.rowCount || deleted.rowCount === 0) {
    throw new NotFoundError('Layanan tidak ditemukan.');
  }
}

export async function getPublicSchedulePg(): Promise<{
  publicSlots: PublicSlotDTO[];
  blockedDates: BlockedDateDTO[];
  customSlots: CustomSlotDTO[];
  services: ServiceDTO[];
}> {
  const pool = await ensureSchema();

  const [slotsRes, blockedRes, customRes, servicesRes] = await Promise.all([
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
    pool.query(
      `SELECT id, name, subtitle, price, duration_minutes, description, includes, tier, sort_order
       FROM services
       ORDER BY sort_order ASC, name ASC`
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
    services: servicesRes.rows.map((r) => mapServiceRow(r as Record<string, unknown>)),
  };
}

export async function setSlotBlockedPg(
  date: string,
  time: string,
  blocked: boolean
): Promise<void> {
  const valid = validateDateAndTime(date, time);
  const pool = await ensureSchema();

  if (blocked) {
    const existing = await pool.query(
      'SELECT status FROM public_slots WHERE slot_key = $1 LIMIT 1',
      [valid.slotKey]
    );
    if (existing.rowCount && existing.rowCount > 0) {
      if (existing.rows[0].status === 'booked') {
        throw new BookingConflictError(
          'Slot jam ini sudah dibooking pelanggan. Batalkan reservasinya terlebih dahulu untuk membuka/memblokir manual.'
        );
      }
      return;
    }

    await pool.query(
      `INSERT INTO public_slots (slot_key, date, time, status, booking_id, service_id, updated_at)
       VALUES ($1, $2, $3, 'blocked', NULL, NULL, NOW())
       ON CONFLICT (slot_key) DO NOTHING`,
      [valid.slotKey, valid.date, valid.time]
    );
  } else {
    await pool.query(
      `DELETE FROM public_slots WHERE slot_key = $1 AND status = 'blocked'`,
      [valid.slotKey]
    );
  }
}

export async function setDateBlockedPg(
  date: string,
  blocked: boolean,
  reason?: string
): Promise<void> {
  const cleanDate = typeof date === 'string' ? date.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new ValidationError('Format tanggal tidak valid (gunakan YYYY-MM-DD).');
  }
  const pool = await ensureSchema();

  if (blocked) {
    const cleanReason =
      typeof reason === 'string' && reason.trim()
        ? reason.trim().slice(0, 120)
        : 'Kapster sedang ada jadwal/kegiatan';
    await pool.query(
      `INSERT INTO blocked_dates (date, reason, created_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (date) DO UPDATE SET reason = EXCLUDED.reason`,
      [cleanDate, cleanReason]
    );
  } else {
    await pool.query('DELETE FROM blocked_dates WHERE date = $1', [cleanDate]);
  }
}

export async function addCustomSlotPg(date: string, time: string): Promise<CustomSlotDTO> {
  const valid = validateDateAndTime(date, time);
  const pool = await ensureSchema();
  await pool.query(
    `INSERT INTO custom_slots (slot_key, date, time, created_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (slot_key) DO NOTHING`,
    [valid.slotKey, valid.date, valid.time]
  );
  return { slotKey: valid.slotKey, date: valid.date, time: valid.time };
}

export async function removeCustomSlotPg(slotKey: string): Promise<void> {
  const cleanKey = typeof slotKey === 'string' ? slotKey.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}$/.test(cleanKey)) {
    throw new ValidationError('Format slotKey tidak valid.');
  }
  const pool = await ensureSchema();
  const bookedCheck = await pool.query(
    `SELECT status FROM public_slots WHERE slot_key = $1 AND status = 'booked' LIMIT 1`,
    [cleanKey]
  );
  if (bookedCheck.rowCount && bookedCheck.rowCount > 0) {
    throw new BookingConflictError('Slot ekstra sedang terbooking pelanggan sehingga tidak bisa dihapus.');
  }
  await pool.query('DELETE FROM custom_slots WHERE slot_key = $1', [cleanKey]);
  await pool.query(`DELETE FROM public_slots WHERE slot_key = $1 AND status = 'blocked'`, [cleanKey]);
}

export async function createAtomicReservationPg(
  input: CreateReservationInput
): Promise<CreatedBookingDTO> {
  const pool = await ensureSchema();
  const liveServices = await listServicesPg();
  const valid = validateReservationPayload(input, liveServices);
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
