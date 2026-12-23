import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  MessageCircle,
  Plus,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  BlockedDateRecord,
  CustomSlotRecord,
  PublicSlotRecord,
} from '../../data/catalog';
import type {
  AdminSchedulePayload,
  ReservationRecord,
  ReservationStatus,
} from '../../lib/reservationsApi';
import {
  addDaysISO,
  computeSlotsForDate,
  formatIndonesianDate,
  formatLocalDateISO,
  toSlotKey,
} from '../../utils/bookingLogic';

interface AdminAvailabilityPanelProps {
  publicSlots: PublicSlotRecord[];
  blockedDates: BlockedDateRecord[];
  customSlots: CustomSlotRecord[];
  reservations: ReservationRecord[];
  mutating: boolean;
  onMutateSchedule: (payload: AdminSchedulePayload) => Promise<void>;
  onUpdateReservationStatus: (row: ReservationRecord, nextStatus: ReservationStatus) => Promise<void>;
  updatingRowId: string | null;
}

function toWaChatUrl(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  const intl = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : digits;
  return `https://wa.me/${intl}`;
}

export const AdminAvailabilityPanel: React.FC<AdminAvailabilityPanelProps> = ({
  publicSlots,
  blockedDates,
  customSlots,
  reservations,
  mutating,
  onMutateSchedule,
  onUpdateReservationStatus,
  updatingRowId,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const todayIso = useMemo(() => formatLocalDateISO(now), [now]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedBookedKey, setSelectedBookedKey] = useState<string | null>(null);
  const [showBlockDateForm, setShowBlockDateForm] = useState(false);
  const [blockReason, setBlockReason] = useState('');
  const [showAddSlotForm, setShowAddSlotForm] = useState(false);
  const [customTime, setCustomTime] = useState('21:00');
  const [localError, setLocalError] = useState<string | null>(null);

  const blockedRecord = useMemo(
    () => blockedDates.find((b) => b.date === selectedDate) ?? null,
    [blockedDates, selectedDate]
  );

  const dailySlots = useMemo(
    () =>
      computeSlotsForDate({
        date: selectedDate,
        selectedSlotKey: null,
        publicSlots,
        blockedDates,
        customSlots,
        now,
      }),
    [selectedDate, publicSlots, blockedDates, customSlots, now]
  );

  // Map active reservations by slotKey so clicking "Terbook" shows booking details
  const activeBookingBySlotKey = useMemo(() => {
    const map = new Map<string, ReservationRecord>();
    for (const r of reservations) {
      if (r.status === 'Cancelled') continue;
      const key = r.slotKey || toSlotKey(r.tanggalReservasi, r.jamReservasi.slice(0, 5));
      map.set(key, r);
    }
    return map;
  }, [reservations]);

  const counts = useMemo(() => {
    let available = 0;
    let booked = 0;
    let blocked = 0;
    for (const s of dailySlots) {
      if (s.state === 'available') available += 1;
      else if (s.state === 'booked') booked += 1;
      else if (s.state === 'blocked') blocked += 1;
    }
    return { available, booked, blocked };
  }, [dailySlots]);

  const selectedBooking = selectedBookedKey ? activeBookingBySlotKey.get(selectedBookedKey) ?? null : null;

  const handleShiftDate = (delta: number) => {
    setSelectedDate((prev) => addDaysISO(prev, delta));
    setSelectedBookedKey(null);
    setLocalError(null);
  };

  const handleSlotClick = async (slotKey: string, time: string, state: string) => {
    setLocalError(null);
    if (state === 'booked') {
      setSelectedBookedKey((prev) => (prev === slotKey ? null : slotKey));
      return;
    }
    if (state === 'past') return;
    if (blockedRecord) {
      setLocalError('Tanggal ini sedang ditutup seharian. Buka kembali tanggal untuk mengatur jam satuan.');
      return;
    }
    if (state === 'available') {
      await onMutateSchedule({ action: 'block_slot', date: selectedDate, time });
    } else if (state === 'blocked') {
      await onMutateSchedule({ action: 'unblock_slot', date: selectedDate, time });
    }
  };

  const handleBlockDateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    await onMutateSchedule({
      action: 'block_date',
      date: selectedDate,
      reason: blockReason.trim() || 'Kapster sedang ada jadwal/kegiatan',
    });
    setBlockReason('');
    setShowBlockDateForm(false);
  };

  const handleAddCustomSlotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(customTime)) {
      setLocalError('Format jam harus HH:MM (contoh: 21:00).');
      return;
    }
    await onMutateSchedule({
      action: 'add_custom_slot',
      date: selectedDate,
      time: customTime,
    });
    setShowAddSlotForm(false);
  };

  return (
    <div className="space-y-5" data-testid="admin-availability-panel">
      {/* Main Slot Grid Card matching user's cobalt availability UI */}
      <div className="luxury-card rounded-3xl p-5 sm:p-7">
        {/* Top Toolbar: Date Picker + Hari Ini + Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-black/10 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-xl border border-black/12 dark:border-white/14 bg-white dark:bg-[#0B0C10]">
              <button
                type="button"
                aria-label="Hari sebelumnya"
                onClick={() => handleShiftDate(-1)}
                className="inline-flex h-10 w-10 items-center justify-center text-[#4F5565] dark:text-slate-300 hover:text-[#05060A] dark:hover:text-white transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center border-x border-black/12 dark:border-white/14 px-3">
                <label htmlFor="admin-availability-date" className="sr-only">
                  Pilih tanggal ketersediaan
                </label>
                <input
                  id="admin-availability-date"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) {
                      setSelectedDate(e.target.value);
                      setSelectedBookedKey(null);
                      setLocalError(null);
                    }
                  }}
                  className="bg-transparent py-2 font-mono text-xs sm:text-sm text-[#05060A] dark:text-white focus:outline-none tabular-nums dark:[color-scheme:dark]"
                />
              </div>
              <button
                type="button"
                aria-label="Hari berikutnya"
                onClick={() => handleShiftDate(1)}
                className="inline-flex h-10 w-10 items-center justify-center text-[#4F5565] dark:text-slate-300 hover:text-[#05060A] dark:hover:text-white transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedDate(todayIso);
                setSelectedBookedKey(null);
              }}
              className="rounded-xl border border-black/12 dark:border-white/14 bg-white dark:bg-[#0B0C10] px-4 py-2.5 text-xs font-semibold text-[#05060A] dark:text-slate-200 hover:border-[#1630E8] hover:text-[#1630E8] dark:hover:border-[#6E85FF] dark:hover:text-[#8EA0FF] transition-colors whitespace-nowrap"
            >
              Hari Ini
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={mutating}
              onClick={() => {
                setShowAddSlotForm((prev) => !prev);
                setShowBlockDateForm(false);
                setLocalError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-xs font-semibold text-[#05060A] dark:text-white hover:border-[#1630E8] hover:text-[#1630E8] dark:hover:border-[#6E85FF] disabled:opacity-50 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Jam Ekstra</span>
            </button>

            {blockedRecord ? (
              <button
                type="button"
                disabled={mutating}
                onClick={() => void onMutateSchedule({ action: 'unblock_date', date: selectedDate })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors"
              >
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Buka Seharian</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={mutating}
                onClick={() => {
                  setShowBlockDateForm((prev) => !prev);
                  setShowAddSlotForm(false);
                  setLocalError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/55 disabled:opacity-50 transition-colors"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tutup Seharian</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Forms */}
        {showBlockDateForm && !blockedRecord && (
          <form
            onSubmit={(e) => void handleBlockDateSubmit(e)}
            className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 p-3.5"
          >
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              maxLength={120}
              placeholder="Alasan tutup (misal: Acara keluarga, Workshop, Libur)..."
              className="flex-1 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#0B0C10] px-3.5 py-2 text-xs sm:text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={mutating}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                Simpan Tutup
              </button>
              <button
                type="button"
                aria-label="Batal tutup tanggal"
                onClick={() => setShowBlockDateForm(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/12 dark:border-white/15 text-[#4F5565] dark:text-white/70"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}

        {showAddSlotForm && (
          <form
            onSubmit={(e) => void handleAddCustomSlotSubmit(e)}
            className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-2xl border border-[#1630E8]/30 bg-[#1630E8]/5 dark:bg-[#1630E8]/15 p-3.5"
          >
            <label htmlFor="admin-extra-time" className="text-xs font-semibold text-[#05060A] dark:text-white whitespace-nowrap">
              Tambah jam ekstra (WITA):
            </label>
            <input
              id="admin-extra-time"
              type="time"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value)}
              className="rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#0B0C10] px-3 py-2 font-mono text-sm text-[#05060A] dark:text-white focus:border-[#1630E8] focus:outline-none dark:[color-scheme:dark]"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={mutating}
                className="rounded-xl bg-[#1630E8] hover:bg-[#1127C7] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                Tambahkan Slot
              </button>
              <button
                type="button"
                aria-label="Batal tambah jam ekstra"
                onClick={() => setShowAddSlotForm(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/12 dark:border-white/15 text-[#4F5565] dark:text-white/70"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}

        {localError && (
          <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">
            {localError}
          </p>
        )}

        {/* Legend Row (mirrors screenshot) */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <div className="flex items-center gap-2 text-[#05060A] dark:text-slate-300">
              <span className="h-3.5 w-3.5 rounded bg-[#1630E8] inline-block" aria-hidden="true" />
              <span>Tersedia</span>
            </div>
            <div className="flex items-center gap-2 text-[#05060A] dark:text-slate-300">
              <span className="h-3.5 w-3.5 rounded bg-red-600/85 inline-block" aria-hidden="true" />
              <span>Terbook</span>
            </div>
            <div className="flex items-center gap-2 text-[#05060A] dark:text-slate-300">
              <span className="h-3.5 w-3.5 rounded bg-amber-500/85 inline-block" aria-hidden="true" />
              <span>Diblokir Admin</span>
            </div>
            <div className="flex items-center gap-2 text-[#4F5565] dark:text-slate-400">
              <span className="h-3.5 w-3.5 rounded bg-slate-200 dark:bg-[#171920] border border-slate-300 dark:border-white/16 inline-block" aria-hidden="true" />
              <span>Lewat</span>
            </div>
          </div>

          <p className="text-[11px] text-[#4F5565] dark:text-slate-400">
            Klik slot biru untuk blokir · Klik slot kuning untuk buka kembali
          </p>
        </div>

        {/* Date Heading & Live Counts */}
        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#05060A] dark:text-white">
            {formatIndonesianDate(selectedDate)}
          </h2>
          <p className="text-xs font-mono text-[#4F5565] dark:text-slate-400 tabular-nums">
            {counts.available} tersedia · {counts.booked} terbook
            {counts.blocked > 0 ? ` · ${counts.blocked} diblokir` : ''}
          </p>
        </div>

        {/* Full-Day Blocked Banner */}
        {blockedRecord ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-50/75 dark:bg-rose-950/30 p-7 text-center">
            <Ban className="mx-auto h-7 w-7 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <p className="mt-2.5 font-display text-lg font-bold text-[#05060A] dark:text-white">
              Tanggal Ini Ditutup Seharian
            </p>
            <p className="mt-1 text-xs sm:text-sm text-[#4F5565] dark:text-slate-300">
              Alasan: {blockedRecord.reason}
            </p>
            <button
              type="button"
              disabled={mutating}
              onClick={() => void onMutateSchedule({ action: 'unblock_date', date: selectedDate })}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#1630E8] hover:bg-[#1127C7] disabled:opacity-50 px-5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Buka Kembali Tanggal Ini</span>
            </button>
          </div>
        ) : (
          /* 6-Column Cobalt Slot Cards (matches screenshot) */
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {dailySlots.map((slot) => {
              const isBooked = slot.state === 'booked';
              const isBlocked = slot.state === 'blocked';
              const isAvailable = slot.state === 'available';
              const isPast = slot.state === 'past';
              const isSelectedBooked = selectedBookedKey === slot.slotKey;

              let cardClass =
                'border-black/10 dark:border-white/10 bg-[#F2F3F6] dark:bg-[#0D0E12]/70 text-slate-400 dark:text-slate-600 cursor-not-allowed';
              let statusLabel = 'Lewat';
              let IconComponent = Clock;

              if (isAvailable) {
                cardClass =
                  'border-[#1630E8] bg-[#1630E8] hover:bg-[#1127C7] text-white cobalt-glow-subtle hover:-translate-y-0.5 cursor-pointer';
                statusLabel = slot.isExtra ? 'Tersedia (Ekstra)' : 'Tersedia';
              } else if (isBooked) {
                cardClass = isSelectedBooked
                  ? 'border-red-600 bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 ring-2 ring-red-500/40 cursor-pointer'
                  : 'border-red-500/40 bg-red-50 dark:bg-red-950/35 hover:bg-red-100/80 dark:hover:bg-red-950/50 text-red-700 dark:text-red-300 cursor-pointer';
                statusLabel = 'Terbook';
              } else if (isBlocked) {
                cardClass =
                  'border-amber-500/50 bg-amber-50 dark:bg-amber-950/35 hover:bg-amber-100/80 dark:hover:bg-amber-950/50 text-amber-800 dark:text-amber-200 cursor-pointer';
                statusLabel = 'Diblokir';
                IconComponent = Lock;
              }

              return (
                <div key={slot.slotKey} className="relative group">
                  <button
                    type="button"
                    disabled={isPast || mutating}
                    aria-label={`Slot ${slot.time} WITA status ${statusLabel}${
                      isAvailable
                        ? ', klik untuk memblokir'
                        : isBlocked
                          ? ', klik untuk membuka'
                          : isBooked
                            ? ', klik untuk detail reservasi'
                            : ''
                    }`}
                    onClick={() => void handleSlotClick(slot.slotKey, slot.time, slot.state)}
                    className={`w-full flex flex-col items-start justify-between rounded-xl border p-3.5 text-left transition-all min-h-[82px] disabled:opacity-70 ${cardClass}`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-mono text-base font-bold tabular-nums">
                        {slot.time}
                      </span>
                      <IconComponent className="h-3.5 w-3.5 opacity-85 shrink-0" aria-hidden="true" />
                    </div>
                    <span className="mt-2 text-xs font-semibold opacity-95 truncate w-full">
                      {statusLabel}
                    </span>
                  </button>

                  {slot.isExtra && !isBooked && (
                    <button
                      type="button"
                      disabled={mutating}
                      aria-label={`Hapus jam ekstra ${slot.time}`}
                      onClick={() =>
                        void onMutateSchedule({ action: 'remove_custom_slot', slotKey: slot.slotKey })
                      }
                      className="absolute -top-1.5 -right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#05060A] text-white dark:bg-white dark:text-[#05060A] shadow hover:bg-rose-600 dark:hover:bg-rose-500 dark:hover:text-white transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Inline Booking Summary when a "Terbook" slot is clicked */}
        {selectedBookedKey && (
          <div className="mt-5 rounded-2xl border border-red-500/30 bg-red-50/60 dark:bg-red-950/25 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-300">
                  Detail Slot Terbook
                </p>
                {selectedBooking ? (
                  <div className="mt-2 space-y-1.5 text-xs sm:text-sm">
                    <p className="font-bold text-[#05060A] dark:text-white text-base">
                      {selectedBooking.nama}{' '}
                      <span className="font-mono text-xs font-normal text-[#4F5565] dark:text-white/55">
                        ({selectedBooking.bookingCode})
                      </span>
                    </p>
                    <p className="font-semibold text-[#1630E8] dark:text-[#8EA0FF]">
                      {selectedBooking.layanan} · {selectedBooking.jamReservasi} WITA
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#4F5565] dark:text-white/70">
                      <a
                        href={toWaChatUrl(selectedBooking.whatsapp)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[#1630E8] dark:text-[#8EA0FF] hover:underline"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        {selectedBooking.whatsapp}
                      </a>
                      <span>Status: <strong>{selectedBooking.status}</strong></span>
                    </div>
                    {selectedBooking.catatan && (
                      <p className="text-xs text-[#4F5565] dark:text-white/65">
                        Catatan: {selectedBooking.catatan}
                      </p>
                    )}

                    <div className="pt-2 flex flex-wrap items-center gap-1.5">
                      {(['Pending', 'Confirmed', 'Cancelled'] as const).map((statusOption) => {
                        const isCurrent = selectedBooking.status === statusOption;
                        return (
                          <button
                            key={statusOption}
                            type="button"
                            disabled={updatingRowId === selectedBooking.id || isCurrent}
                            onClick={() => void onUpdateReservationStatus(selectedBooking, statusOption)}
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                              isCurrent
                                ? 'bg-[#05060A] text-white dark:bg-white dark:text-[#05060A]'
                                : 'border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0C10] text-[#4F5565] dark:text-white/80 hover:border-[#1630E8] hover:text-[#1630E8]'
                            }`}
                          >
                            {statusOption}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-[#4F5565] dark:text-white/70">
                    Slot ini terkunci di database. Cek tab Tabel Reservasi untuk informasi lengkap.
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Tutup detail slot"
                onClick={() => setSelectedBookedKey(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-black/10 dark:border-white/15 text-[#4F5565] dark:text-white/70 hover:text-[#05060A] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Blocked Dates List */}
      <div className="luxury-card rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#05060A] dark:text-white">
              Daftar Tanggal Libur / Ditutup
            </h3>
            <p className="text-xs text-[#4F5565] dark:text-white/55">
              Tanggal di bawah otomatis tidak bisa dipesan pelanggan.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-[#4F5565] dark:text-white/60 tabular-nums">
            {blockedDates.length} tanggal
          </span>
        </div>

        {blockedDates.length === 0 ? (
          <div className="flex items-center gap-2 rounded-2xl border border-dashed border-black/12 dark:border-white/15 px-4 py-4 text-xs text-[#4F5565] dark:text-white/55">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
            <span>Belum ada tanggal libur. Semua tanggal aktif mengikuti pengaturan slot per jam.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {blockedDates.map((bd) => (
              <div
                key={bd.date}
                className="flex items-center justify-between gap-3 rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-[#05060A] dark:text-white tabular-nums">
                    {bd.date}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4F5565] dark:text-white/60 truncate">
                    {bd.reason}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={mutating}
                  aria-label={`Buka kembali tanggal ${bd.date}`}
                  onClick={() => void onMutateSchedule({ action: 'unblock_date', date: bd.date })}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#101217] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
