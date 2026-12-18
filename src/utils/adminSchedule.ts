import type { FirestoreReservationRecord, ReservationStatus } from '../lib/firestoreService';

export interface ReservationFilterOptions {
  searchQuery: string;
  statusFilter: 'ALL' | ReservationStatus;
  dateFilter: string;
}

export interface TimeSlotGroup {
  time: string;
  hasActiveBooking: boolean;
  items: FirestoreReservationRecord[];
}

export interface DateScheduleGroup {
  date: string;
  totalCount: number;
  activeCount: number;
  slots: TimeSlotGroup[];
}

export function filterReservations(
  rows: FirestoreReservationRecord[],
  options: ReservationFilterOptions
): FirestoreReservationRecord[] {
  const q = options.searchQuery.trim().toLowerCase();
  const targetDate = options.dateFilter.trim();

  return rows.filter((row) => {
    if (options.statusFilter !== 'ALL' && row.status !== options.statusFilter) {
      return false;
    }
    if (targetDate && row.tanggalReservasi !== targetDate) {
      return false;
    }
    if (!q) return true;

    return (
      row.nama.toLowerCase().includes(q) ||
      row.whatsapp.toLowerCase().includes(q) ||
      row.layanan.toLowerCase().includes(q) ||
      row.catatan.toLowerCase().includes(q) ||
      row.tanggalReservasi.toLowerCase().includes(q) ||
      row.jamReservasi.toLowerCase().includes(q) ||
      row.bookingCode.toLowerCase().includes(q)
    );
  });
}

function normalizeTimeValue(jam: string): string {
  const match = jam.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : jam.trim();
}

/**
 * Groups reservations by date (today & upcoming dates ascending first,
 * followed by past dates descending) and then sorts time slots ascending.
 */
export function groupReservationsByDateAndTime(
  rows: FirestoreReservationRecord[],
  todayIso: string
): DateScheduleGroup[] {
  const byDate = new Map<string, FirestoreReservationRecord[]>();

  for (const row of rows) {
    const key = row.tanggalReservasi || 'Tanpa Tanggal';
    const bucket = byDate.get(key);
    if (bucket) {
      bucket.push(row);
    } else {
      byDate.set(key, [row]);
    }
  }

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => {
    const aUpcoming = a >= todayIso;
    const bUpcoming = b >= todayIso;
    if (aUpcoming && !bUpcoming) return -1;
    if (!aUpcoming && bUpcoming) return 1;
    if (aUpcoming && bUpcoming) return a.localeCompare(b);
    return b.localeCompare(a);
  });

  return sortedDates.map((date) => {
    const items = byDate.get(date) ?? [];
    const byTime = new Map<string, FirestoreReservationRecord[]>();

    for (const item of items) {
      const timeKey = normalizeTimeValue(item.jamReservasi) || '00:00';
      const slotItems = byTime.get(timeKey);
      if (slotItems) {
        slotItems.push(item);
      } else {
        byTime.set(timeKey, [item]);
      }
    }

    const sortedTimes = Array.from(byTime.keys()).sort((a, b) => a.localeCompare(b));
    const slots: TimeSlotGroup[] = sortedTimes.map((time) => {
      const slotItems = (byTime.get(time) ?? []).slice().sort((a, b) => {
        // Active bookings first, then newest input
        const aCancelled = a.status === 'Cancelled' ? 1 : 0;
        const bCancelled = b.status === 'Cancelled' ? 1 : 0;
        if (aCancelled !== bCancelled) return aCancelled - bCancelled;
        return b.createdAtIso.localeCompare(a.createdAtIso);
      });

      return {
        time,
        hasActiveBooking: slotItems.some((item) => item.status !== 'Cancelled'),
        items: slotItems,
      };
    });

    const activeCount = items.filter((item) => item.status !== 'Cancelled').length;

    return {
      date,
      totalCount: items.length,
      activeCount,
      slots,
    };
  });
}

export function formatReservationTimestamp(isoString: string): string {
  if (!isoString) return '-';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;

  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return isoString;
  }
}
