import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Ban } from 'lucide-react';
import {
  BARBER_SERVICES,
  getServiceById,
  type BarberService,
  type BlockedDateRecord,
  type CustomSlotRecord,
  type PublicSlotRecord,
  type ServiceId,
} from '../data/catalog';
import {
  addDaysISO,
  computeSlotsForDate,
  formatIndonesianDate,
  formatLocalDateISO,
  formatRupiah,
  formatShortDay,
  getWeekDates,
  isPastDate,
  toSlotKey,
} from '../utils/bookingLogic';

interface ScheduleSectionProps {
  services?: BarberService[];
  selectedDate: string;
  selectedTime: string;
  selectedServiceId: ServiceId;
  publicSlots: PublicSlotRecord[];
  blockedDates: BlockedDateRecord[];
  customSlots: CustomSlotRecord[];
  loadingSchedule: boolean;
  onSelectDate: (date: string) => void;
  onSelectSlot: (date: string, time: string) => void;
  onSelectServiceFilter: (serviceId: ServiceId) => void;
}

export const ScheduleSection: React.FC<ScheduleSectionProps> = ({
  services = BARBER_SERVICES,
  selectedDate,
  selectedTime,
  selectedServiceId,
  publicSlots,
  blockedDates,
  customSlots,
  loadingSchedule,
  onSelectDate,
  onSelectSlot,
  onSelectServiceFilter,
}) => {
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [serviceFilter, setServiceFilter] = useState<'all' | ServiceId>('all');

  const serviceList = services.length > 0 ? services : BARBER_SERVICES;
  const now = new Date();
  const todayIso = formatLocalDateISO(now);
  const selectedSlotKey = selectedDate && selectedTime ? toSlotKey(selectedDate, selectedTime) : null;

  const activeService = useMemo(
    () =>
      serviceFilter === 'all'
        ? getServiceById(selectedServiceId, serviceList)
        : getServiceById(serviceFilter, serviceList),
    [serviceFilter, selectedServiceId, serviceList]
  );

  const blockedMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of blockedDates) {
      map.set(b.date, b.reason);
    }
    return map;
  }, [blockedDates]);

  const dailySlots = useMemo(
    () =>
      computeSlotsForDate({
        date: selectedDate,
        selectedSlotKey,
        publicSlots,
        blockedDates,
        customSlots,
        now,
      }),
    [selectedDate, selectedSlotKey, publicSlots, blockedDates, customSlots, now]
  );

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const weeklyMatrix = useMemo(
    () =>
      weekDates.map((d) => ({
        date: d,
        short: formatShortDay(d),
        blockedReason: blockedMap.get(d),
        slots: computeSlotsForDate({
          date: d,
          selectedSlotKey,
          publicSlots,
          blockedDates,
          customSlots,
          now,
        }),
      })),
    [weekDates, blockedMap, selectedSlotKey, publicSlots, blockedDates, customSlots, now]
  );

  const handleShiftDate = (delta: number) => {
    const next = addDaysISO(selectedDate, delta);
    if (!isPastDate(next, todayIso)) {
      onSelectDate(next);
    }
  };

  const handleServiceChange = (val: string) => {
    if (val === 'all') {
      setServiceFilter('all');
    } else {
      const sid = val as ServiceId;
      setServiceFilter(sid);
      onSelectServiceFilter(sid);
    }
  };

  const canGoPrev = !isPastDate(
    addDaysISO(selectedDate, viewMode === 'daily' ? -1 : -7),
    todayIso
  );

  const availableDailyCount = dailySlots.filter(
    (s) => s.state === 'available' || s.state === 'selected'
  ).length;
  const bookedDailyCount = dailySlots.filter((s) => s.state === 'booked').length;
  const selectedDateBlockedReason = blockedMap.get(selectedDate);

  return (
    <section
      id="jadwal"
      className="scroll-mt-16 border-b border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-black py-16 lg:py-20 transition-colors"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        {/* Section Heading & View Mode Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1630E8] dark:text-[#8EA0FF]">
              Ketersediaan Real-Time · Slot Per Jam
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#05060A] dark:text-white">
              Jadwal Booking @saannbi
            </h2>
            <p className="mt-2 text-sm text-[#4F5565] dark:text-slate-400">
              Pilih tanggal dan jam yang masih tersedia untuk langsung mengisi formulir reservasi.
            </p>
          </div>

          {/* Daily / Weekly Segmented Control */}
          <div
            role="tablist"
            aria-label="Mode tampilan jadwal"
            className="inline-flex self-start lg:self-auto items-center rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#101217] p-1 shadow-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'daily'}
              onClick={() => setViewMode('daily')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                viewMode === 'daily'
                  ? 'bg-[#1630E8] text-white cobalt-glow-subtle'
                  : 'text-[#4F5565] dark:text-slate-400 hover:text-[#05060A] dark:hover:text-white'
              }`}
            >
              Tampilan Harian
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'weekly'}
              onClick={() => setViewMode('weekly')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                viewMode === 'weekly'
                  ? 'bg-[#1630E8] text-white cobalt-glow-subtle'
                  : 'text-[#4F5565] dark:text-slate-400 hover:text-[#05060A] dark:hover:text-white'
              }`}
            >
              Tampilan Mingguan
            </button>
          </div>
        </div>

        {/* Main Cobalt Schedule Container */}
        <div className="mt-8 luxury-card rounded-2xl p-5 sm:p-7">
          {/* Filters Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-black/10 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10]">
                <button
                  type="button"
                  aria-label={viewMode === 'daily' ? 'Hari sebelumnya' : 'Minggu sebelumnya'}
                  disabled={!canGoPrev}
                  onClick={() => handleShiftDate(viewMode === 'daily' ? -1 : -7)}
                  className="inline-flex h-10 w-10 items-center justify-center text-[#4F5565] dark:text-slate-300 hover:text-[#05060A] dark:hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="relative flex items-center border-x border-black/12 dark:border-white/14 px-3">
                  <label htmlFor="schedule-date-filter" className="sr-only">
                    Filter Tanggal
                  </label>
                  <input
                    id="schedule-date-filter"
                    type="date"
                    min={todayIso}
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value && !isPastDate(e.target.value, todayIso)) {
                        onSelectDate(e.target.value);
                      }
                    }}
                    className="bg-transparent py-2 font-mono text-xs sm:text-sm text-[#05060A] dark:text-white focus:outline-none tabular-nums dark:[color-scheme:dark]"
                  />
                </div>
                <button
                  type="button"
                  aria-label={viewMode === 'daily' ? 'Hari berikutnya' : 'Minggu berikutnya'}
                  onClick={() => handleShiftDate(viewMode === 'daily' ? 1 : 7)}
                  className="inline-flex h-10 w-10 items-center justify-center text-[#4F5565] dark:text-slate-300 hover:text-[#05060A] dark:hover:text-white transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onSelectDate(todayIso)}
                className="rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-xs font-semibold text-[#05060A] dark:text-slate-200 hover:border-[#1630E8] dark:hover:border-[#6E85FF] hover:text-[#1630E8] dark:hover:text-[#8EA0FF] transition-colors whitespace-nowrap shrink-0"
              >
                Hari Ini
              </button>
            </div>

            {/* Service Filter */}
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="schedule-service-filter" className="text-xs text-[#4F5565] dark:text-slate-400">
                Filter Layanan
              </label>
              <select
                id="schedule-service-filter"
                value={serviceFilter}
                onChange={(e) => handleServiceChange(e.target.value)}
                className="rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#05060A] dark:text-white focus:border-[#1630E8] dark:focus:border-[#6E85FF] focus:outline-none"
              >
                <option value="all">Semua Layanan</option>
                {serviceList.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name} ({svc.durationMinutes} mnt · {formatRupiah(svc.price)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Accessible Color Legend */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center gap-2 text-[#05060A] dark:text-slate-300">
                <span className="h-3.5 w-3.5 rounded bg-[#1630E8] inline-block" aria-hidden="true" />
                <span>Tersedia</span>
              </div>
              <div className="flex items-center gap-2 text-[#05060A] dark:text-slate-300">
                <span
                  className="h-3.5 w-3.5 rounded bg-[#0B0C10] dark:bg-[#1C1F27] ring-2 ring-[#4C63FF] inline-block"
                  aria-hidden="true"
                />
                <span>Sedang Dipilih</span>
              </div>
              <div className="flex items-center gap-2 text-[#05060A] dark:text-slate-300">
                <span className="h-3.5 w-3.5 rounded bg-red-600/85 inline-block" aria-hidden="true" />
                <span>Terbook</span>
              </div>
              <div className="flex items-center gap-2 text-[#4F5565] dark:text-slate-400">
                <span className="h-3.5 w-3.5 rounded bg-slate-200 dark:bg-[#171920] border border-slate-300 dark:border-white/16 inline-block" aria-hidden="true" />
                <span>Lewat / Diblokir</span>
              </div>
            </div>

            <div className="text-[#4F5565] dark:text-slate-400 font-mono tabular-nums">
              {activeService.name} · {activeService.durationMinutes} mnt ·{' '}
              <span className="font-semibold text-[#05060A] dark:text-white">
                {formatRupiah(activeService.price)}
              </span>
            </div>
          </div>

          {/* Loading Skeleton */}
          {loadingSchedule ? (
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {Array.from({ length: 11 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-20 rounded-xl border border-black/10 dark:border-white/10 bg-[#EFEFF2] dark:bg-[#14161D] animate-pulse"
                />
              ))}
            </div>
          ) : viewMode === 'daily' ? (
            /* DAILY VIEW */
            <div className="mt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                <h3 className="font-display text-lg font-bold text-[#05060A] dark:text-white">
                  {formatIndonesianDate(selectedDate)}
                </h3>
                <p className="text-xs font-mono text-[#4F5565] dark:text-slate-400 tabular-nums">
                  {availableDailyCount} tersedia · {bookedDailyCount} terbook
                </p>
              </div>

              {selectedDateBlockedReason ? (
                <div className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#0B0C10] p-8 text-center">
                  <Ban className="mx-auto h-7 w-7 text-red-500 dark:text-red-400" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg font-bold text-[#05060A] dark:text-white">
                    Tanggal Tidak Tersedia
                  </p>
                  <p className="mt-1 text-sm text-[#4F5565] dark:text-slate-400">
                    Alasan: {selectedDateBlockedReason}. Silakan pilih tanggal lain yang tersedia.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                  {dailySlots.map((slot) => {
                    const isBooked = slot.state === 'booked';
                    const isSelected = slot.state === 'selected';
                    const isAvailable = slot.state === 'available';
                    const isDisabled = isBooked || slot.state === 'blocked' || slot.state === 'past';

                    let cardClass =
                      'border-black/10 dark:border-white/10 bg-[#F2F3F6] dark:bg-[#0D0E12]/70 text-slate-400 dark:text-slate-600 cursor-not-allowed';
                    let statusLabel = slot.state === 'past' ? 'Lewat' : 'Diblokir';

                    if (isAvailable) {
                      cardClass =
                        'border-[#1630E8] bg-[#1630E8] hover:bg-[#1127C7] text-white cobalt-glow-subtle hover:-translate-y-0.5';
                      statusLabel = slot.isExtra ? 'Tersedia (Ekstra)' : 'Tersedia';
                    } else if (isSelected) {
                      cardClass =
                        'border-[#4C63FF] bg-[#0B0C10] dark:bg-[#1C1F27] text-white ring-2 ring-[#4C63FF]';
                      statusLabel = 'Dipilih';
                    } else if (isBooked) {
                      cardClass =
                        'border-red-500/40 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300 cursor-not-allowed';
                      statusLabel = 'Terbook';
                    }

                    return (
                      <button
                        key={slot.slotKey}
                        type="button"
                        disabled={isDisabled}
                        aria-label={`Slot ${slot.time} WITA pada ${slot.date} status ${statusLabel}`}
                        aria-pressed={isSelected}
                        onClick={() => onSelectSlot(slot.date, slot.time)}
                        className={`flex flex-col items-start justify-between rounded-xl border p-3.5 text-left transition-all min-h-[78px] ${cardClass}`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="font-mono text-base font-bold tabular-nums">
                            {slot.time}
                          </span>
                          <Clock className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                        </div>
                        <span className="mt-2 text-xs font-semibold opacity-95">
                          {statusLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* WEEKLY VIEW */
            <div className="mt-6 overflow-x-auto pb-2">
              <div className="grid grid-cols-7 gap-3 min-w-[760px]">
                {weeklyMatrix.map((dayCol) => {
                  const isCurrentSelectedDay = dayCol.date === selectedDate;
                  return (
                    <div
                      key={dayCol.date}
                      className={`flex flex-col rounded-xl border p-3 ${
                        isCurrentSelectedDay
                          ? 'border-[#1630E8]/60 dark:border-[#6E85FF]/70 bg-[#F4F5F8] dark:bg-[#171920]'
                          : 'border-black/10 dark:border-white/10 bg-[#F8F8FA] dark:bg-[#0B0C10]/85'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectDate(dayCol.date)}
                        className="pb-2.5 mb-2.5 border-b border-black/10 dark:border-white/10 text-left"
                      >
                        <p className="text-xs text-[#4F5565] dark:text-slate-400">
                          {dayCol.short.weekday}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-[#05060A] dark:text-white tabular-nums">
                          {dayCol.short.dayNum} {dayCol.short.monthShort}
                        </p>
                      </button>

                      {dayCol.blockedReason ? (
                        <div className="flex-1 flex flex-col items-center justify-center py-6 text-center">
                          <span className="text-xs font-semibold text-red-600 dark:text-red-300">
                            Libur / Blokir
                          </span>
                          <span className="mt-1 text-[11px] text-[#4F5565] dark:text-slate-400 line-clamp-2">
                            {dayCol.blockedReason}
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {dayCol.slots.map((slot) => {
                            const isBooked = slot.state === 'booked';
                            const isSelected = slot.state === 'selected';
                            const isAvailable = slot.state === 'available';
                            const isDisabled =
                              isBooked || slot.state === 'blocked' || slot.state === 'past';

                            let btnClass =
                              'bg-[#F2F3F6] dark:bg-[#0F1116] text-slate-400 dark:text-slate-600 border-black/10 dark:border-white/10 cursor-not-allowed';
                            let shortStatus = slot.state === 'past' ? 'Lewat' : 'Tutup';

                            if (isAvailable) {
                              btnClass =
                                'bg-[#1630E8] hover:bg-[#1127C7] text-white border-[#1630E8] font-semibold';
                              shortStatus = 'Buka';
                            } else if (isSelected) {
                              btnClass =
                                'bg-[#0B0C10] dark:bg-[#1C1F27] text-white border-[#4C63FF] ring-1 ring-[#4C63FF]';
                              shortStatus = 'Dipilih';
                            } else if (isBooked) {
                              btnClass =
                                'bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300 border-red-400/50 cursor-not-allowed';
                              shortStatus = 'Book';
                            }

                            return (
                              <button
                                key={slot.slotKey}
                                type="button"
                                disabled={isDisabled}
                                aria-label={`Mingguan ${dayCol.date} jam ${slot.time} ${shortStatus}`}
                                onClick={() => onSelectSlot(slot.date, slot.time)}
                                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-mono tabular-nums transition-colors ${btnClass}`}
                              >
                                <span>{slot.time}</span>
                                <span className="font-sans text-[11px] font-semibold">
                                  {shortStatus}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
