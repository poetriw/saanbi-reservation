import {
  BARBER_PROFILE,
  BARBER_SERVICES,
  DEFAULT_HOURLY_SLOTS,
  type BlockedDateRecord,
  type BookingRecord,
  type BookingStatus,
  type CustomSlotRecord,
  type PublicSlotRecord,
  type ServiceId,
} from '../data/catalog';

export const ALLOWED_SERVICE_IDS = new Set<ServiceId>(BARBER_SERVICES.map((s) => s.id));

const CUSTOMER_HISTORY_KEY = 'saanbi_customer_booking_history_v1';

export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offsetDays);
  return formatLocalDateISO(dt);
}

export function toSlotKey(date: string, time: string): string {
  return `${date}_${time.replace(':', '-')}`;
}

export function isPastDate(dateIso: string, todayIso: string): boolean {
  return dateIso < todayIso;
}

export function isPastSlot(dateIso: string, timeHHMM: string, now: Date): boolean {
  const todayIso = formatLocalDateISO(now);
  if (dateIso < todayIso) return true;
  if (dateIso > todayIso) return false;
  const [hh, mm] = timeHHMM.split(':').map(Number);
  const slotMinutes = hh * 60 + mm;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return slotMinutes <= nowMinutes;
}

export type SlotVisualState = 'available' | 'selected' | 'booked' | 'blocked' | 'past';

export interface ComputedSlot {
  date: string;
  time: string;
  slotKey: string;
  state: SlotVisualState;
  isExtra: boolean;
  serviceId?: string;
}

export function computeSlotsForDate(params: {
  date: string;
  selectedSlotKey: string | null;
  publicSlots: PublicSlotRecord[];
  blockedDates: BlockedDateRecord[];
  customSlots: CustomSlotRecord[];
  now: Date;
}): ComputedSlot[] {
  const { date, selectedSlotKey, publicSlots, blockedDates, customSlots, now } = params;
  const dateBlocked = blockedDates.some((b) => b.date === date);

  const extraTimes = customSlots
    .filter((c) => c.date === date)
    .map((c) => c.time);

  const uniqueTimes = Array.from(new Set([...DEFAULT_HOURLY_SLOTS, ...extraTimes])).sort();
  const publicMap = new Map<string, PublicSlotRecord>();
  for (const ps of publicSlots) {
    if (ps.date === date) {
      publicMap.set(ps.slotKey, ps);
    }
  }

  return uniqueTimes.map((time) => {
    const slotKey = toSlotKey(date, time);
    const existing = publicMap.get(slotKey);
    const isExtra = !DEFAULT_HOURLY_SLOTS.includes(time);

    let state: SlotVisualState = 'available';
    if (dateBlocked || existing?.status === 'blocked') {
      state = 'blocked';
    } else if (existing?.status === 'booked') {
      state = 'booked';
    } else if (isPastSlot(date, time, now)) {
      state = 'past';
    } else if (selectedSlotKey === slotKey) {
      state = 'selected';
    }

    return {
      date,
      time,
      slotKey,
      state,
      isExtra,
      serviceId: existing?.serviceId,
    };
  });
}

export function getWeekDates(startIso: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysISO(startIso, i));
}

export function generateBookingCode(dateIso: string, randomSeed?: number): string {
  const compactDate = dateIso.replace(/-/g, '').slice(2); // YYMMDD
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  let n =
    typeof randomSeed === 'number'
      ? Math.abs(Math.floor(randomSeed))
      : Math.floor(Math.random() * 1679616);
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[n % alphabet.length];
    n = Math.floor(n / alphabet.length) + (i + 7) * 13;
  }
  return `SNB-${compactDate}-${suffix}`;
}

export interface ReservationFormInput {
  fullName: string;
  whatsapp: string;
  instagram: string;
  serviceId: ServiceId;
  date: string;
  time: string;
  notes: string;
}

export interface ValidationErrors {
  fullName?: string;
  whatsapp?: string;
  instagram?: string;
  serviceId?: string;
  date?: string;
  time?: string;
  notes?: string;
}

export function sanitizeInstagram(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed.slice(0, 40) : `@${trimmed}`.slice(0, 40);
}

export function normalizeWhatsapp(raw: string): string {
  return raw.replace(/[^\d+\-\s]/g, '').trim().slice(0, 20);
}

export function isValidIndonesianWhatsApp(raw: string): boolean {
  const compact = raw.replace(/[\s\-()]/g, '');
  return /^(08|\+?628)\d{7,13}$/.test(compact);
}

export function validateReservationInput(
  input: ReservationFormInput,
  context: {
    now: Date;
    publicSlots: PublicSlotRecord[];
    blockedDates: BlockedDateRecord[];
    allowedServiceIds?: Set<string>;
  }
): ValidationErrors {
  const errors: ValidationErrors = {};
  const todayIso = formatLocalDateISO(context.now);
  const serviceSet = context.allowedServiceIds ?? ALLOWED_SERVICE_IDS;

  const name = input.fullName.trim();
  if (name.length < 2) {
    errors.fullName = 'Nama lengkap wajib diisi (minimal 2 karakter).';
  } else if (name.length > 80) {
    errors.fullName = 'Nama lengkap maksimal 80 karakter.';
  }

  if (!isValidIndonesianWhatsApp(input.whatsapp)) {
    errors.whatsapp = 'Format WhatsApp tidak valid. Gunakan awalan 08 atau +628 (10–15 digit).';
  }

  if (input.instagram.trim().length > 40) {
    errors.instagram = 'Username Instagram maksimal 40 karakter.';
  }

  if (!serviceSet.has(input.serviceId)) {
    errors.serviceId = 'Pilih layanan yang tersedia.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    errors.date = 'Tanggal reservasi wajib dipilih.';
  } else if (isPastDate(input.date, todayIso)) {
    errors.date = 'Tidak bisa memilih tanggal yang sudah lampau.';
  } else if (context.blockedDates.some((b) => b.date === input.date)) {
    errors.date = 'Tanggal tersebut sedang libur / diblokir oleh kapster.';
  }

  if (!/^\d{2}:\d{2}$/.test(input.time)) {
    errors.time = 'Jam reservasi wajib dipilih.';
  } else if (!errors.date) {
    if (isPastSlot(input.date, input.time, context.now)) {
      errors.time = 'Jam tersebut sudah lewat. Pilih slot jam berikutnya.';
    } else {
      const slotKey = toSlotKey(input.date, input.time);
      const conflict = context.publicSlots.find((s) => s.slotKey === slotKey);
      if (conflict?.status === 'booked') {
        errors.time = 'Slot jadwal ini sudah terbook. Silakan pilih jam lain.';
      } else if (conflict?.status === 'blocked') {
        errors.time = 'Slot jadwal ini sedang tidak tersedia.';
      }
    }
  }

  const trimmedNotes = input.notes.trim();
  if (trimmedNotes.length < 2) {
    errors.notes = 'Catatan tambahan wajib diisi (misal: gaya potongan atau "Tidak ada catatan khusus").';
  } else if (trimmedNotes.length > 300) {
    errors.notes = 'Catatan tambahan maksimal 300 karakter.';
  }

  return errors;
}

export function formatIndonesianDate(dateIso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return dateIso;
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function formatShortDay(dateIso: string): { weekday: string; dayNum: string; monthShort: string } {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    weekday: new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(dt),
    dayNum: String(d).padStart(2, '0'),
    monthShort: new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(dt),
  };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function buildAdminNotificationMessage(booking: {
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
    `Nama: ${booking.fullName}`,
    `WhatsApp: ${booking.whatsapp}`,
    `Tanggal: ${formatIndonesianDate(booking.date)}`,
    `Jam: ${booking.time} WITA`,
    `Layanan: ${booking.serviceName}`,
    `Catatan: ${booking.notes}`,
    '',
    'Mohon segera konfirmasi pelanggan.',
  ].join('\n');
}

export function buildWhatsAppMessage(booking: {
  fullName: string;
  whatsapp: string;
  serviceName: string;
  date: string;
  time: string;
  bookingCode?: string;
  notes?: string;
}): string {
  const formattedDate = formatIndonesianDate(booking.date);
  return [
    'Halo Kak @saannbi,',
    '',
    'Saya ingin melakukan reservasi cukur.',
    '',
    `Nama: ${booking.fullName}`,
    `Nomor HP: ${booking.whatsapp}`,
    `Layanan: ${booking.serviceName}`,
    `Tanggal: ${formattedDate}`,
    `Jam: ${booking.time} WITA`,
    booking.notes ? `Catatan: ${booking.notes}` : '',
    booking.bookingCode ? `Kode Booking: ${booking.bookingCode}` : '',
    '',
    'Mohon konfirmasinya. Terima kasih.',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function buildWhatsAppUrl(
  booking: {
    fullName: string;
    whatsapp: string;
    serviceName: string;
    date: string;
    time: string;
    bookingCode?: string;
    notes?: string;
  },
  barberPhone = BARBER_PROFILE.whatsappNumber
): string {
  const text = buildWhatsAppMessage(booking);
  return `https://wa.me/${barberPhone}?text=${encodeURIComponent(text)}`;
}

// === Customer Local Booking History (Zero PII exposed across users) ===
export interface CustomerBookingHistoryItem {
  id: string;
  bookingCode: string;
  fullName: string;
  whatsapp: string;
  serviceName: string;
  price: number;
  date: string;
  time: string;
  notes: string;
  status: BookingStatus;
  createdAtIso: string;
  sheetsSynced?: boolean;
  whatsappNotified?: boolean;
}

export function loadCustomerBookingHistory(): CustomerBookingHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOMER_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomerBookingHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomerBookingToHistory(
  item: CustomerBookingHistoryItem
): CustomerBookingHistoryItem[] {
  const current = loadCustomerBookingHistory();
  const next = [item, ...current.filter((x) => x.bookingCode !== item.bookingCode)].slice(0, 20);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOMER_HISTORY_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function removeCustomerBookingFromHistory(bookingCode: string): CustomerBookingHistoryItem[] {
  const current = loadCustomerBookingHistory();
  const next = current.filter((x) => x.bookingCode !== bookingCode);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOMER_HISTORY_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  }
  return next;
}

export interface BookingAnalytics {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  estimatedRevenue: number;
  weeklySeries: { label: string; date: string; bookings: number }[];
  monthlySeries: { label: string; monthKey: string; bookings: number; revenueK: number }[];
}

export function computeBookingAnalytics(bookings: BookingRecord[], todayIso: string): BookingAnalytics {
  const counts: Record<BookingStatus, number> = {
    Pending: 0,
    Confirmed: 0,
    Completed: 0,
    Cancelled: 0,
  };

  let estimatedRevenue = 0;

  for (const b of bookings) {
    counts[b.status] = (counts[b.status] ?? 0) + 1;
    if (b.status !== 'Cancelled') {
      estimatedRevenue += b.price;
    }
  }

  const weeklySeries = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysISO(todayIso, i - 3);
    const { weekday, dayNum } = formatShortDay(date);
    const count = bookings.filter((b) => b.date === date && b.status !== 'Cancelled').length;
    return {
      label: `${weekday} ${dayNum}`,
      date,
      bookings: count,
    };
  });

  const [ty, tm] = todayIso.split('-').map(Number);
  const monthlySeries = Array.from({ length: 6 }, (_, idx) => {
    const offset = idx - 5;
    const dt = new Date(ty, tm - 1 + offset, 1);
    const monthKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(dt);
    const matched = bookings.filter(
      (b) => b.date.startsWith(monthKey) && b.status !== 'Cancelled'
    );
    const revenueK = Math.round(matched.reduce((acc, item) => acc + item.price, 0) / 1000);
    return {
      label,
      monthKey,
      bookings: matched.length,
      revenueK,
    };
  });

  return {
    total: bookings.length,
    pending: counts.Pending,
    confirmed: counts.Confirmed,
    completed: counts.Completed,
    cancelled: counts.Cancelled,
    estimatedRevenue,
    weeklySeries,
    monthlySeries,
  };
}

export function createAdminSandboxSeed(todayIso: string): {
  bookings: BookingRecord[];
  blockedDates: BlockedDateRecord[];
  customSlots: CustomSlotRecord[];
} {
  const prevMonthDate = (monthsAgo: number, day: number) => {
    const [y, m] = todayIso.split('-').map(Number);
    const dt = new Date(y, m - 1 - monthsAgo, day);
    return formatLocalDateISO(dt);
  };

  const bookings: BookingRecord[] = [
    {
      id: 'demo-1',
      bookingCode: 'SNB-261214-A7K2',
      fullName: 'Raka Pratama',
      whatsapp: '081298765432',
      instagram: '@rakapratama',
      serviceId: 'premium-package',
      serviceName: 'Premium Package',
      price: 165000,
      durationMinutes: 75,
      date: todayIso,
      time: '13:00',
      slotKey: toSlotKey(todayIso, '13:00'),
      notes: 'Mid skin fade tipis, atas jangan terlalu pendek.',
      status: 'Confirmed',
      createdAtIso: `${todayIso}T02:10:00Z`,
      updatedAtIso: `${todayIso}T02:15:00Z`,
    },
    {
      id: 'demo-2',
      bookingCode: 'SNB-261214-M4P9',
      fullName: 'Dimas Aditya',
      whatsapp: '081344556677',
      instagram: '@dimasadit',
      serviceId: 'haircut-styling',
      serviceName: 'Haircut + Styling',
      price: 110000,
      durationMinutes: 60,
      date: todayIso,
      time: '16:00',
      slotKey: toSlotKey(todayIso, '16:00'),
      notes: 'Request French Textured Crop + matte clay.',
      status: 'Pending',
      createdAtIso: `${todayIso}T03:00:00Z`,
      updatedAtIso: `${todayIso}T03:00:00Z`,
    },
    {
      id: 'demo-3',
      bookingCode: 'SNB-261215-X9R3',
      fullName: 'Bagas Mahendra',
      whatsapp: '085712349876',
      instagram: '@bagasmahendra',
      serviceId: 'haircut-beard',
      serviceName: 'Haircut + Beard',
      price: 125000,
      durationMinutes: 60,
      date: addDaysISO(todayIso, 1),
      time: '14:00',
      slotKey: toSlotKey(addDaysISO(todayIso, 1), '14:00'),
      notes: 'Executive Low Taper + rapikan jenggot tipis.',
      status: 'Confirmed',
      createdAtIso: `${todayIso}T01:30:00Z`,
      updatedAtIso: `${todayIso}T01:45:00Z`,
    },
    {
      id: 'demo-4',
      bookingCode: 'SNB-261213-K2N8',
      fullName: 'Farhan Nugroho',
      whatsapp: '081900223344',
      instagram: '@farhannug',
      serviceId: 'haircut-wash',
      serviceName: 'Haircut + Wash',
      price: 95000,
      durationMinutes: 50,
      date: addDaysISO(todayIso, -1),
      time: '18:00',
      slotKey: toSlotKey(addDaysISO(todayIso, -1), '18:00'),
      notes: 'Burst mullet natural.',
      status: 'Completed',
      createdAtIso: `${addDaysISO(todayIso, -2)}T10:00:00Z`,
      updatedAtIso: `${addDaysISO(todayIso, -1)}T19:00:00Z`,
    },
    {
      id: 'demo-5',
      bookingCode: 'SNB-261212-T5W1',
      fullName: 'Kevin Wijaya',
      whatsapp: '082177889900',
      instagram: '',
      serviceId: 'haircut-wash',
      serviceName: 'Haircut + Wash',
      price: 95000,
      durationMinutes: 50,
      date: addDaysISO(todayIso, -2),
      time: '11:00',
      slotKey: toSlotKey(addDaysISO(todayIso, -2), '11:00'),
      notes: 'Batal mendadak keluar kota.',
      status: 'Cancelled',
      createdAtIso: `${addDaysISO(todayIso, -3)}T09:00:00Z`,
      updatedAtIso: `${addDaysISO(todayIso, -2)}T08:00:00Z`,
    },
    {
      id: 'demo-6',
      bookingCode: 'SNB-261118-P8L4',
      fullName: 'Aldo Saputra',
      whatsapp: '081233445566',
      instagram: '@aldosap',
      serviceId: 'premium-package',
      serviceName: 'Premium Package',
      price: 165000,
      durationMinutes: 75,
      date: prevMonthDate(1, 18),
      time: '15:00',
      slotKey: toSlotKey(prevMonthDate(1, 18), '15:00'),
      notes: 'Pompadour persiapan acara.',
      status: 'Completed',
      createdAtIso: `${prevMonthDate(1, 16)}T09:00:00Z`,
      updatedAtIso: `${prevMonthDate(1, 18)}T16:30:00Z`,
    },
    {
      id: 'demo-7',
      bookingCode: 'SNB-261012-C3V6',
      fullName: 'Hendra Gunawan',
      whatsapp: '081399887766',
      instagram: '@hendrag',
      serviceId: 'haircut-beard',
      serviceName: 'Haircut + Beard',
      price: 125000,
      durationMinutes: 60,
      date: prevMonthDate(2, 12),
      time: '17:00',
      slotKey: toSlotKey(prevMonthDate(2, 12), '17:00'),
      notes: 'Low taper + beard line.',
      status: 'Completed',
      createdAtIso: `${prevMonthDate(2, 10)}T12:00:00Z`,
      updatedAtIso: `${prevMonthDate(2, 12)}T18:10:00Z`,
    },
  ];

  const blockedDates: BlockedDateRecord[] = [
    {
      date: addDaysISO(todayIso, 4),
      reason: 'Private Editorial Photoshoot @saannbi',
    },
  ];

  const customSlots: CustomSlotRecord[] = [
    {
      slotKey: toSlotKey(addDaysISO(todayIso, 1), '21:00'),
      date: addDaysISO(todayIso, 1),
      time: '21:00',
    },
  ];

  return { bookings, blockedDates, customSlots };
}
