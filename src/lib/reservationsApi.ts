import type {
  BarberService,
  BlockedDateRecord,
  BookingRecord,
  CustomSlotRecord,
  PublicSlotRecord,
  ServiceId,
  ServiceTier,
} from '../data/catalog';
import type { ReservationFormInput } from '../utils/bookingLogic';

export type ReservationStatus = 'Pending' | 'Confirmed' | 'Cancelled';

export interface ReservationRecord {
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

export interface PublicScheduleResponse {
  ok: boolean;
  code?: string;
  error?: string;
  publicSlots: PublicSlotRecord[];
  blockedDates: BlockedDateRecord[];
  customSlots: CustomSlotRecord[];
  services: BarberService[];
}

export interface AdminSchedulePayload {
  action:
    | 'block_slot'
    | 'unblock_slot'
    | 'block_date'
    | 'unblock_date'
    | 'add_custom_slot'
    | 'remove_custom_slot';
  date?: string;
  time?: string;
  reason?: string;
  slotKey?: string;
}

export interface ServiceMutationPayload {
  name: string;
  subtitle?: string;
  price: number;
  durationMinutes: number;
  description?: string;
  includes: string[];
  tier: ServiceTier;
  sortOrder?: number;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

export async function fetchPublicSchedule(): Promise<PublicScheduleResponse> {
  const res = await fetch('/api/schedule', {
    method: 'GET',
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Partial<PublicScheduleResponse>;
  return {
    ok: res.ok && Boolean(data.ok),
    code: data.code,
    error: data.error,
    publicSlots: Array.isArray(data.publicSlots) ? data.publicSlots : [],
    blockedDates: Array.isArray(data.blockedDates) ? data.blockedDates : [],
    customSlots: Array.isArray(data.customSlots) ? data.customSlots : [],
    services: Array.isArray(data.services) ? data.services : [],
  };
}

export async function createReservation(
  input: ReservationFormInput
): Promise<BookingRecord> {
  const res = await fetch('/api/reservations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: input.fullName,
      whatsapp: input.whatsapp,
      instagram: input.instagram,
      serviceId: input.serviceId,
      date: input.date,
      time: input.time,
      notes: input.notes,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
    booking?: BookingRecord;
  };

  if (!res.ok || !data.ok || !data.booking) {
    throw new ApiRequestError(
      data.error || 'Gagal menyimpan reservasi. Silakan coba lagi.',
      res.status,
      data.code
    );
  }

  return data.booking;
}

export async function fetchAdminReservations(): Promise<ReservationRecord[]> {
  const res = await fetch('/api/admin-reservations', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
    reservations?: ReservationRecord[];
  };

  if (!res.ok || !data.ok) {
    throw new ApiRequestError(
      data.error || 'Gagal memuat data reservasi dari PostgreSQL.',
      res.status,
      data.code
    );
  }

  return Array.isArray(data.reservations) ? data.reservations : [];
}

export async function updateAdminReservationStatus(
  id: string,
  status: ReservationStatus
): Promise<ReservationRecord> {
  const res = await fetch('/api/admin-reservations', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, status }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
    reservation?: ReservationRecord;
  };

  if (!res.ok || !data.ok || !data.reservation) {
    throw new ApiRequestError(
      data.error || 'Gagal memperbarui status reservasi.',
      res.status,
      data.code
    );
  }

  return data.reservation;
}

export async function deleteAdminReservation(id: string): Promise<void> {
  const res = await fetch(`/api/admin-reservations?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
  };

  if (!res.ok || !data.ok) {
    throw new ApiRequestError(
      data.error || 'Gagal menghapus reservasi.',
      res.status,
      data.code
    );
  }
}

export async function fetchAdminSchedule(): Promise<PublicScheduleResponse> {
  const res = await fetch('/api/admin-schedule', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Partial<PublicScheduleResponse>;
  if (!res.ok || !data.ok) {
    throw new ApiRequestError(
      data.error || 'Gagal memuat jadwal ketersediaan.',
      res.status,
      data.code
    );
  }
  return {
    ok: true,
    publicSlots: Array.isArray(data.publicSlots) ? data.publicSlots : [],
    blockedDates: Array.isArray(data.blockedDates) ? data.blockedDates : [],
    customSlots: Array.isArray(data.customSlots) ? data.customSlots : [],
    services: Array.isArray(data.services) ? data.services : [],
  };
}

export async function mutateAdminSchedule(
  payload: AdminSchedulePayload
): Promise<PublicScheduleResponse> {
  const res = await fetch('/api/admin-schedule', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<PublicScheduleResponse>;
  if (!res.ok || !data.ok) {
    throw new ApiRequestError(
      data.error || 'Gagal memperbarui jadwal ketersediaan.',
      res.status,
      data.code
    );
  }
  return {
    ok: true,
    publicSlots: Array.isArray(data.publicSlots) ? data.publicSlots : [],
    blockedDates: Array.isArray(data.blockedDates) ? data.blockedDates : [],
    customSlots: Array.isArray(data.customSlots) ? data.customSlots : [],
    services: Array.isArray(data.services) ? data.services : [],
  };
}

export async function fetchAdminServices(): Promise<BarberService[]> {
  const res = await fetch('/api/admin-services', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
    services?: BarberService[];
  };
  if (!res.ok || !data.ok) {
    throw new ApiRequestError(
      data.error || 'Gagal memuat daftar layanan.',
      res.status,
      data.code
    );
  }
  return Array.isArray(data.services) ? data.services : [];
}

export async function createAdminService(
  payload: ServiceMutationPayload
): Promise<BarberService[]> {
  const res = await fetch('/api/admin-services', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
    services?: BarberService[];
  };
  if (!res.ok || !data.ok) {
    throw new ApiRequestError(
      data.error || 'Gagal menambah layanan.',
      res.status,
      data.code
    );
  }
  return Array.isArray(data.services) ? data.services : [];
}

export async function updateAdminService(
  id: string,
  payload: ServiceMutationPayload
): Promise<BarberService[]> {
  const res = await fetch('/api/admin-services', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...payload }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
    services?: BarberService[];
  };
  if (!res.ok || !data.ok) {
    throw new ApiRequestError(
      data.error || 'Gagal memperbarui layanan.',
      res.status,
      data.code
    );
  }
  return Array.isArray(data.services) ? data.services : [];
}

export async function deleteAdminService(id: string): Promise<BarberService[]> {
  const res = await fetch(`/api/admin-services?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
    services?: BarberService[];
  };
  if (!res.ok || !data.ok) {
    throw new ApiRequestError(
      data.error || 'Gagal menghapus layanan.',
      res.status,
      data.code
    );
  }
  return Array.isArray(data.services) ? data.services : [];
}
