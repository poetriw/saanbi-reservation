import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  RotateCcw,
  Scissors,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BARBER_PROFILE,
  BARBER_SERVICES,
  getServiceById,
  type BarberService,
  type BlockedDateRecord,
  type BookingRecord,
  type CustomSlotRecord,
  type PublicSlotRecord,
  type ServiceId,
} from '../data/catalog';
import {
  addDaysISO,
  buildAdminNotificationMessage,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  computeSlotsForDate,
  formatIndonesianDate,
  formatLocalDateISO,
  formatRupiah,
  toSlotKey,
  validateReservationInput,
  type ReservationFormInput,
  type ValidationErrors,
} from '../utils/bookingLogic';

export interface ReservationSubmitOutcome {
  booking: BookingRecord;
  statusMessage: string;
  sheetsSynced: boolean;
  whatsappNotified: boolean;
}

interface ReservationSectionProps {
  services?: BarberService[];
  selectedDate: string;
  selectedTime: string;
  selectedServiceId: ServiceId;
  publicSlots: PublicSlotRecord[];
  blockedDates: BlockedDateRecord[];
  customSlots: CustomSlotRecord[];
  onChangeDate: (date: string) => void;
  onChangeTime: (time: string) => void;
  onChangeService: (serviceId: ServiceId) => void;
  onSubmitReservation: (input: ReservationFormInput) => Promise<ReservationSubmitOutcome>;
}

function formatCompactPrice(amount: number): string {
  if (amount >= 1000 && amount % 1000 === 0) {
    return `Rp ${amount / 1000}K`;
  }
  return formatRupiah(amount);
}

export const ReservationSection: React.FC<ReservationSectionProps> = ({
  services = BARBER_SERVICES,
  selectedDate,
  selectedTime,
  selectedServiceId,
  publicSlots,
  blockedDates,
  customSlots,
  onChangeDate,
  onChangeTime,
  onChangeService,
  onSubmitReservation,
}) => {
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [instagram, setInstagram] = useState('');
  const [notes, setNotes] = useState('');

  const [errors, setErrors] = useState<ValidationErrors>({});
  const [formBannerError, setFormBannerError] = useState<string | null>(null);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOutcome, setConfirmedOutcome] = useState<ReservationSubmitOutcome | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const serviceList = services.length > 0 ? services : BARBER_SERVICES;
  const allowedServiceIds = useMemo(
    () => new Set(serviceList.map((s) => s.id)),
    [serviceList]
  );

  const now = new Date();
  const todayIso = formatLocalDateISO(now);
  const tomorrowIso = addDaysISO(todayIso, 1);
  const dayAfterIso = addDaysISO(todayIso, 2);
  const selectedService = getServiceById(selectedServiceId, serviceList);

  const slotsForSelectedDate = useMemo(
    () =>
      computeSlotsForDate({
        date: selectedDate,
        selectedSlotKey: selectedTime ? toSlotKey(selectedDate, selectedTime) : null,
        publicSlots,
        blockedDates,
        customSlots,
        now,
      }),
    [selectedDate, selectedTime, publicSlots, blockedDates, customSlots, now]
  );

  const availableTimeSlots = useMemo(
    () => slotsForSelectedDate.filter((s) => s.state === 'available' || s.state === 'selected'),
    [slotsForSelectedDate]
  );

  const blockedRecord = useMemo(
    () => blockedDates.find((b) => b.date === selectedDate),
    [blockedDates, selectedDate]
  );

  const currentPayload: ReservationFormInput = {
    fullName,
    whatsapp,
    instagram,
    serviceId: selectedServiceId,
    date: selectedDate,
    time: selectedTime,
    notes,
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormBannerError(null);

    const validationErrors = validateReservationInput(currentPayload, {
      now: new Date(),
      publicSlots,
      blockedDates,
      allowedServiceIds,
    });
    setErrors(validationErrors);

    const errorCount = Object.keys(validationErrors).length;
    if (errorCount > 0) {
      setFormBannerError(
        `Mohon lengkapi ${errorCount} kolom yang wajib diisi atau perbaiki format yang ditandai merah.`
      );
      return;
    }

    setShowSummaryModal(true);
  };

  const handleConfirmBooking = async () => {
    setSubmitting(true);
    setFormBannerError(null);

    const recheck = validateReservationInput(currentPayload, {
      now: new Date(),
      publicSlots,
      blockedDates,
      allowedServiceIds,
    });
    if (Object.keys(recheck).length > 0) {
      setErrors(recheck);
      setFormBannerError('Mohon periksa kembali data reservasi Anda.');
      setShowSummaryModal(false);
      setSubmitting(false);
      return;
    }

    try {
      const outcome = await onSubmitReservation(currentPayload);
      setConfirmedOutcome(outcome);
      setShowSummaryModal(false);
      setFullName('');
      setWhatsapp('');
      setInstagram('');
      setNotes('');
      setErrors({});
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('permission')
          ? 'Slot tersebut baru saja menjadi tidak tersedia. Silakan pilih jam lain.'
          : 'Gagal menyimpan reservasi. Periksa koneksi Anda lalu coba lagi.';
      setFormBannerError(msg);
      setShowSummaryModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard API fallback ignored silently
    }
  };

  const handleNewReservation = () => {
    setConfirmedOutcome(null);
    setFormBannerError(null);
    onChangeTime('');
  };

  // === SUCCESS CONFIRMATION VIEW ===
  if (confirmedOutcome) {
    const confirmedBooking = confirmedOutcome.booking;
    const waUrl = buildWhatsAppUrl({
      fullName: confirmedBooking.fullName,
      whatsapp: confirmedBooking.whatsapp,
      serviceName: confirmedBooking.serviceName,
      date: confirmedBooking.date,
      time: confirmedBooking.time,
      notes: confirmedBooking.notes,
      bookingCode: confirmedBooking.bookingCode,
    });
    const adminAlertPreview = buildAdminNotificationMessage({
      fullName: confirmedBooking.fullName,
      whatsapp: confirmedBooking.whatsapp,
      date: confirmedBooking.date,
      time: confirmedBooking.time,
      serviceName: confirmedBooking.serviceName,
      notes: confirmedBooking.notes,
    });
    const customerWaPreview = buildWhatsAppMessage({
      fullName: confirmedBooking.fullName,
      whatsapp: confirmedBooking.whatsapp,
      serviceName: confirmedBooking.serviceName,
      date: confirmedBooking.date,
      time: confirmedBooking.time,
      notes: confirmedBooking.notes,
      bookingCode: confirmedBooking.bookingCode,
    });

    return (
      <section
        id="reservasi"
        className="scroll-mt-16 border-b border-black/10 dark:border-white/10 bg-white dark:bg-black py-16 lg:py-22 transition-colors"
      >
        <div className="mx-auto max-w-[860px] px-4 sm:px-6">
          <div className="luxury-card rounded-3xl p-6 sm:p-10">
            <div
              role="status"
              data-testid="reservation-success-banner"
              className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-3.5 text-sm text-emerald-900 dark:text-emerald-200"
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">{confirmedOutcome.statusMessage}</p>
                <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300/90">
                  Jadwal bersama Kapster {BARBER_PROFILE.barberName} ({BARBER_PROFILE.handle}) telah terkunci real-time dan tersimpan di Riwayat Booking perangkat Anda.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-black/10 dark:border-white/10">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#243BFF] dark:text-[#8EA0FF]">
                  Konfirmasi Reservasi Resmi
                </p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#05060A] dark:text-white">
                  Jadwal Anda Sudah Terkunci
                </h2>
              </div>

              <div className="flex items-center gap-2 rounded-2xl border border-[#243BFF]/35 dark:border-[#6E85FF]/45 bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-2.5">
                <div>
                  <p className="text-[11px] text-[#4F5565] dark:text-slate-400">Kode Booking</p>
                  <p
                    data-testid="booking-code"
                    className="font-mono text-base font-bold text-[#243BFF] dark:text-[#8EA0FF] tabular-nums"
                  >
                    {confirmedBooking.bookingCode}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Salin kode booking"
                  onClick={() => void handleCopyCode(confirmedBooking.bookingCode)}
                  className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-black/12 dark:border-white/14 bg-white dark:bg-[#101217] text-[#05060A] dark:text-slate-200 hover:border-[#243BFF] dark:hover:border-[#6E85FF]"
                >
                  {copiedCode ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
              <div>
                <dt className="text-xs text-[#4F5565] dark:text-slate-400">Nama Pelanggan</dt>
                <dd className="mt-1 font-semibold text-[#05060A] dark:text-white">
                  {confirmedBooking.fullName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#4F5565] dark:text-slate-400">Nomor WhatsApp</dt>
                <dd className="mt-1 font-mono font-medium text-[#05060A] dark:text-white tabular-nums">
                  {confirmedBooking.whatsapp}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#4F5565] dark:text-slate-400">Pilihan Layanan</dt>
                <dd className="mt-1 font-semibold text-[#05060A] dark:text-white">
                  {confirmedBooking.serviceName} ·{' '}
                  <span className="font-mono text-[#243BFF] dark:text-[#8EA0FF] tabular-nums">
                    {formatRupiah(confirmedBooking.price)}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#4F5565] dark:text-slate-400">Jadwal Sesi</dt>
                <dd className="mt-1 font-semibold text-[#05060A] dark:text-white">
                  {formatIndonesianDate(confirmedBooking.date)} ·{' '}
                  <span className="font-mono text-[#243BFF] dark:text-[#8EA0FF] tabular-nums">
                    {confirmedBooking.time} WITA
                  </span>
                </dd>
              </div>
              {confirmedBooking.instagram && (
                <div>
                  <dt className="text-xs text-[#4F5565] dark:text-slate-400">Instagram</dt>
                  <dd className="mt-1 text-[#252832] dark:text-slate-200">
                    {confirmedBooking.instagram}
                  </dd>
                </div>
              )}
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#4F5565] dark:text-slate-400">Catatan Tambahan</dt>
                <dd className="mt-1 text-[#252832] dark:text-slate-300">
                  {confirmedBooking.notes}
                </dd>
              </div>
            </dl>

            <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#0B0C10] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#243BFF] dark:text-[#8EA0FF] mb-2">
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Notifikasi Kapster</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-[#252832] dark:text-slate-300 leading-relaxed">
                  {adminAlertPreview}
                </pre>
              </div>

              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#0B0C10] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#05060A] dark:text-slate-200 mb-2">
                  <MessageCircle className="h-3.5 w-3.5 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
                  <span>Pesan Konfirmasi WhatsApp Anda</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-[#252832] dark:text-slate-300 leading-relaxed">
                  {customerWaPreview}
                </pre>
              </div>
            </div>

            <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2.5 rounded-full bg-[#243BFF] hover:bg-[#1A30E8] px-6 py-3.5 text-sm font-semibold text-white transition-all cobalt-glow whitespace-nowrap"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Kirim Konfirmasi ke WhatsApp Kapster
              </a>

              <button
                type="button"
                onClick={handleNewReservation}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#101217] hover:border-[#243BFF] dark:hover:border-white px-5 py-3.5 text-sm font-semibold text-[#05060A] dark:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Buat Reservasi Baru
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // === MAXIMIZED INDIVIDUAL RESERVATION FORM VIEW ===
  const isDelivery = selectedServiceId === 'delivery-haircut';

  return (
    <section
      id="reservasi"
      className="scroll-mt-16 border-b border-black/10 dark:border-white/10 bg-white dark:bg-black py-16 lg:py-22 transition-colors duration-300"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        {/* Focused Section Header */}
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#243BFF] dark:text-[#8EA0FF]">
            Reservasi Online Privat · Kapster {BARBER_PROFILE.barberName} ({BARBER_PROFILE.handle})
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-[#05060A] dark:text-white leading-[1.1]">
            Booking Jadwal Cukur Anda
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#4F5565] dark:text-white/65 leading-relaxed">
            Pilih layanan, tanggal, dan jam yang tersedia secara langsung di bawah ini. Jadwal terkunci otomatis real-time di database kami dan siap diteruskan ke WhatsApp Kapster.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Main Interactive 3-Step Reservation Form (8 Columns — Centerpiece) */}
          <div className="lg:col-span-8">
            <form
              onSubmit={handleReviewSubmit}
              noValidate
              className="luxury-card rounded-3xl p-6 sm:p-8 space-y-8"
            >
              {formBannerError && (
                <div
                  role="alert"
                  data-testid="reservation-error-banner"
                  className="flex items-start gap-3 rounded-2xl border border-red-500/40 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-800 dark:text-red-200"
                >
                  <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formBannerError}</span>
                </div>
              )}

              {/* STEP 1: Interactive Quick-Pick Service Grid */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#243BFF] text-[11px] font-bold text-white tabular-nums">
                      1
                    </span>
                    <h3 className="font-display text-base sm:text-lg font-bold text-[#05060A] dark:text-white">
                      Pilih Layanan
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-[#4F5565] dark:text-white/55 tabular-nums">
                    {serviceList.length} pilihan
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Pilih layanan cukur Kapster SAANBI"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
                >
                  {serviceList.map((svc) => {
                    const active = selectedServiceId === svc.id;
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChangeService(svc.id)}
                        className={`text-left rounded-2xl border p-3.5 transition-all ${
                          active
                            ? 'border-[#243BFF] bg-[#243BFF]/8 dark:bg-[#243BFF]/18 shadow-[0_0_0_1px_rgba(36,59,255,0.4)]'
                            : 'border-black/10 dark:border-white/12 bg-[#F6F7F9] dark:bg-[#0B0C10] hover:border-black/25 dark:hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs sm:text-[13px] font-bold text-[#05060A] dark:text-white leading-snug">
                            {svc.name.replace(' by @saannbi', '')}
                          </span>
                          {active && (
                            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#243BFF] text-white">
                              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                          <span className="text-sm font-bold text-[#243BFF] dark:text-[#8EA0FF]">
                            {formatCompactPrice(svc.price)}
                          </span>
                          <span className="text-[11px] text-[#4F5565] dark:text-white/50">
                            {svc.durationMinutes} mnt
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Accessible synced select for keyboard / screen readers */}
                <label htmlFor="booking-service" className="sr-only">
                  Pilihan Layanan *
                </label>
                <select
                  id="booking-service"
                  value={selectedServiceId}
                  onChange={(e) => onChangeService(e.target.value as ServiceId)}
                  className="sr-only"
                >
                  {serviceList.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name} — {formatRupiah(svc.price)} ({svc.durationMinutes} mnt)
                    </option>
                  ))}
                </select>
              </div>

              {/* STEP 2: Quick Date Picker + Live 1-Click Hourly Slot Grid */}
              <div className="pt-6 border-t border-black/10 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#243BFF] text-[11px] font-bold text-white tabular-nums">
                      2
                    </span>
                    <h3 className="font-display text-base sm:text-lg font-bold text-[#05060A] dark:text-white">
                      Pilih Tanggal &amp; Jam (WITA)
                    </h3>
                  </div>

                  {/* Quick Date Shortcuts */}
                  <div className="inline-flex items-center gap-1.5">
                    {[
                      { label: 'Hari Ini', iso: todayIso },
                      { label: 'Besok', iso: tomorrowIso },
                      { label: 'Lusa', iso: dayAfterIso },
                    ].map((quick) => {
                      const active = selectedDate === quick.iso;
                      return (
                        <button
                          key={quick.iso}
                          type="button"
                          onClick={() => {
                            onChangeDate(quick.iso);
                            onChangeTime('');
                            if (errors.date) setErrors((p) => ({ ...p, date: undefined }));
                          }}
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#05060A] text-white dark:bg-white dark:text-[#05060A]'
                              : 'border border-black/12 dark:border-white/14 bg-transparent text-[#4F5565] dark:text-white/70 hover:text-[#05060A] dark:hover:text-white'
                          }`}
                        >
                          {quick.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="booking-date"
                      className="block text-xs font-semibold text-[#252832] dark:text-slate-300 mb-2"
                    >
                      Tanggal Reservasi <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="booking-date"
                      type="date"
                      min={todayIso}
                      value={selectedDate}
                      onChange={(e) => {
                        onChangeDate(e.target.value);
                        onChangeTime('');
                        if (errors.date) setErrors((p) => ({ ...p, date: undefined }));
                      }}
                      className={`w-full rounded-xl border bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3 font-mono text-sm text-[#05060A] dark:text-white focus:outline-none tabular-nums dark:[color-scheme:dark] ${
                        errors.date
                          ? 'border-red-500'
                          : 'border-black/12 dark:border-white/14 focus:border-[#243BFF] dark:focus:border-[#6E85FF]'
                      }`}
                    />
                    {errors.date && (
                      <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{errors.date}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-time"
                      className="block text-xs font-semibold text-[#252832] dark:text-slate-300 mb-2"
                    >
                      Jam Reservasi <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="booking-time"
                      value={selectedTime}
                      onChange={(e) => {
                        onChangeTime(e.target.value);
                        if (errors.time) setErrors((p) => ({ ...p, time: undefined }));
                      }}
                      className={`w-full rounded-xl border bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3 font-mono text-sm text-[#05060A] dark:text-white focus:outline-none tabular-nums ${
                        errors.time
                          ? 'border-red-500'
                          : 'border-black/12 dark:border-white/14 focus:border-[#243BFF] dark:focus:border-[#6E85FF]'
                      }`}
                    >
                      <option value="">
                        {availableTimeSlots.length > 0
                          ? `Pilih dari ${availableTimeSlots.length} jam tersedia`
                          : 'Tidak ada slot tersedia'}
                      </option>
                      {availableTimeSlots.map((slot) => (
                        <option key={slot.slotKey} value={slot.time}>
                          {slot.time} WITA{slot.isExtra ? ' (Slot Ekstra)' : ''}
                        </option>
                      ))}
                    </select>
                    {errors.time && (
                      <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{errors.time}</p>
                    )}
                  </div>
                </div>

                {/* Live 1-Click Slot Grid directly inside Reservation Form */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-[11px] text-[#4F5565] dark:text-white/55 mb-2">
                    <span>Klik cepat jam tersedia ({formatIndonesianDate(selectedDate)})</span>
                    <span className="font-mono tabular-nums">
                      {availableTimeSlots.length} slot buka
                    </span>
                  </div>

                  {blockedRecord ? (
                    <div className="rounded-xl border border-red-500/30 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
                      Tanggal ini tidak tersedia: <strong>{blockedRecord.reason}</strong>. Silakan pilih tanggal lain.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                      {slotsForSelectedDate.map((slot) => {
                        const isSelected = slot.time === selectedTime;
                        const isAvailable = slot.state === 'available' || slot.state === 'selected';
                        const isBooked = slot.state === 'booked';

                        return (
                          <button
                            key={slot.slotKey}
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => {
                              onChangeTime(slot.time);
                              if (errors.time) setErrors((p) => ({ ...p, time: undefined }));
                            }}
                            aria-label={`Pilih jam ${slot.time} WITA (${isBooked ? 'Tidak tersedia' : isAvailable ? 'Tersedia' : slot.state === 'past' ? 'Lewat' : 'Tidak tersedia'})`}
                            className={`rounded-xl px-2.5 py-2.5 text-center font-mono text-xs font-semibold tabular-nums transition-all ${
                              isSelected
                                ? 'bg-[#243BFF] text-white shadow-[0_6px_18px_-4px_rgba(36,59,255,0.65)] ring-2 ring-[#243BFF]/40'
                                : isAvailable
                                  ? 'border border-[#243BFF]/35 bg-[#243BFF]/6 dark:bg-[#243BFF]/14 text-[#05060A] dark:text-white hover:bg-[#243BFF] hover:text-white hover:border-[#243BFF]'
                                  : isBooked
                                    ? 'border border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-400 cursor-not-allowed line-through'
                                    : 'border border-black/8 dark:border-white/8 bg-black/4 dark:bg-white/4 text-[#4F5565]/50 dark:text-white/25 cursor-not-allowed'
                            }`}
                          >
                            {slot.time}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* STEP 3: Customer Identity & Notes */}
              <div className="pt-6 border-t border-black/10 dark:border-white/10 space-y-5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#243BFF] text-[11px] font-bold text-white tabular-nums">
                    3
                  </span>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#05060A] dark:text-white">
                    Data Pelanggan &amp; Catatan
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="booking-fullname"
                      className="block text-xs font-semibold text-[#252832] dark:text-slate-300 mb-2"
                    >
                      Nama Pelanggan <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="booking-fullname"
                      type="text"
                      required
                      maxLength={80}
                      placeholder="Contoh: Raka Pratama"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (errors.fullName) setErrors((p) => ({ ...p, fullName: undefined }));
                      }}
                      className={`w-full rounded-xl border bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3 text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none ${
                        errors.fullName
                          ? 'border-red-500'
                          : 'border-black/12 dark:border-white/14 focus:border-[#243BFF] dark:focus:border-[#6E85FF]'
                      }`}
                    />
                    {errors.fullName && (
                      <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{errors.fullName}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-whatsapp"
                      className="block text-xs font-semibold text-[#252832] dark:text-slate-300 mb-2"
                    >
                      Nomor WhatsApp <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="booking-whatsapp"
                      type="tel"
                      required
                      maxLength={20}
                      placeholder="0812xxxxxxxx atau +628xxxxxxxx"
                      value={whatsapp}
                      onChange={(e) => {
                        setWhatsapp(e.target.value);
                        if (errors.whatsapp) setErrors((p) => ({ ...p, whatsapp: undefined }));
                      }}
                      className={`w-full rounded-xl border bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3 font-mono text-sm text-[#05060A] dark:text-white placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none tabular-nums ${
                        errors.whatsapp
                          ? 'border-red-500'
                          : 'border-black/12 dark:border-white/14 focus:border-[#243BFF] dark:focus:border-[#6E85FF]'
                      }`}
                    />
                    {errors.whatsapp && (
                      <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{errors.whatsapp}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="booking-instagram"
                    className="block text-xs font-semibold text-[#252832] dark:text-slate-300 mb-2"
                  >
                    Instagram <span className="text-slate-400 dark:text-slate-500 font-normal">(Opsional)</span>
                  </label>
                  <input
                    id="booking-instagram"
                    type="text"
                    maxLength={40}
                    placeholder="@username"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3 text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#243BFF] dark:focus:border-[#6E85FF] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label
                      htmlFor="booking-notes"
                      className="block text-xs font-semibold text-[#252832] dark:text-slate-300"
                    >
                      {isDelivery ? 'Alamat Lengkap & Request Gaya Rambut' : 'Catatan Tambahan'}{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <span className="font-mono text-[11px] text-[#4F5565] dark:text-slate-400 tabular-nums">
                      {notes.length}/300
                    </span>
                  </div>
                  <textarea
                    id="booking-notes"
                    required
                    rows={3}
                    maxLength={300}
                    placeholder={
                      isDelivery
                        ? 'Tuliskan alamat lengkap di Makassar, patokan lokasi, serta gaya potongan yang diinginkan'
                        : 'Contoh: Mid skin fade tipis, bagian atas tetap bertekstur (atau tulis referensi gaya Anda)'
                    }
                    value={notes}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      if (errors.notes) setErrors((p) => ({ ...p, notes: undefined }));
                    }}
                    className={`w-full rounded-xl border bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3 text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none resize-none ${
                      errors.notes
                        ? 'border-red-500'
                        : 'border-black/12 dark:border-white/14 focus:border-[#243BFF] dark:focus:border-[#6E85FF]'
                    }`}
                  />
                  {errors.notes && (
                    <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{errors.notes}</p>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="w-full rounded-full bg-[#243BFF] hover:bg-[#1A30E8] px-6 py-4 text-sm sm:text-base font-bold text-white transition-all cobalt-glow hover:-translate-y-0.5"
                  >
                    Tinjau Ringkasan Booking
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Sticky Live Booking Ticket Summary Sidebar (4 Columns) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            <div className="luxury-card rounded-3xl p-6">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-black/10 dark:border-white/10">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#243BFF] dark:text-[#8EA0FF]">
                    Ringkasan Reservasi
                  </p>
                  <p className="mt-0.5 font-display text-lg font-extrabold text-[#05060A] dark:text-white">
                    Kapster {BARBER_PROFILE.barberName}
                  </p>
                </div>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#243BFF]/10 text-[#243BFF] dark:bg-[#243BFF]/20 dark:text-[#8EA0FF]">
                  <Scissors className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>

              <dl className="mt-5 space-y-3.5 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#4F5565] dark:text-white/55 flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Kapster
                  </dt>
                  <dd className="font-semibold text-[#05060A] dark:text-white text-right">
                    {BARBER_PROFILE.fullName} ({BARBER_PROFILE.handle})
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#4F5565] dark:text-white/55 flex items-center gap-1.5">
                    <Scissors className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Layanan
                  </dt>
                  <dd className="font-semibold text-[#05060A] dark:text-white text-right">
                    {selectedService.name}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#4F5565] dark:text-white/55 flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Tanggal
                  </dt>
                  <dd className="font-medium text-[#05060A] dark:text-white text-right">
                    {formatIndonesianDate(selectedDate)}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#4F5565] dark:text-white/55 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Jam Sesi
                  </dt>
                  <dd className="font-mono font-semibold text-right tabular-nums">
                    {selectedTime ? (
                      <span className="text-[#243BFF] dark:text-[#8EA0FF]">
                        {selectedTime} WITA ({selectedService.durationMinutes} mnt)
                      </span>
                    ) : (
                      <span className="text-[#4F5565] dark:text-white/45">Belum dipilih</span>
                    )}
                  </dd>
                </div>
              </dl>

              {/* Included highlights of chosen service */}
              <div className="mt-5 pt-4 border-t border-black/10 dark:border-white/10">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4F5565] dark:text-white/50 mb-2.5">
                  Termasuk Dalam Sesi
                </p>
                <ul className="space-y-1.5">
                  {selectedService.includes.slice(0, 3).map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-[#252832] dark:text-white/80">
                      <Check className="h-3.5 w-3.5 text-[#243BFF] dark:text-[#8EA0FF] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Total Estimation */}
              <div className="mt-5 pt-4 border-t border-black/10 dark:border-white/10 flex items-baseline justify-between gap-3">
                <span className="text-xs font-semibold text-[#4F5565] dark:text-white/60">
                  Total Estimasi
                </span>
                <span className="font-mono text-2xl font-bold text-[#05060A] dark:text-white tabular-nums">
                  {formatRupiah(selectedService.price)}
                </span>
              </div>

              <p className="mt-4 text-xs text-[#4F5565] dark:text-white/55 leading-relaxed">
                Harap hadir 10 menit sebelum sesi dimulai. Pembayaran dilakukan langsung setelah sesi selesai (QRIS, transfer bank, atau tunai).
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Pre-Confirmation Summary Modal */}
      {showSummaryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="summary-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-lg luxury-card rounded-3xl p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-black/10 dark:border-white/10">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#243BFF] dark:text-[#8EA0FF]">
                  Langkah Terakhir
                </p>
                <h3
                  id="summary-modal-title"
                  className="mt-1 font-display text-2xl font-bold text-[#05060A] dark:text-white"
                >
                  Ringkasan Reservasi
                </h3>
              </div>
              <button
                type="button"
                aria-label="Tutup ringkasan reservasi"
                onClick={() => setShowSummaryModal(false)}
                className="p-2 rounded-lg text-[#4F5565] hover:text-[#05060A] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[#4F5565] dark:text-slate-400">Nama Pelanggan</dt>
                <dd className="font-semibold text-[#05060A] dark:text-white text-right">
                  {fullName.trim()}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4F5565] dark:text-slate-400">WhatsApp</dt>
                <dd className="font-mono text-[#05060A] dark:text-white tabular-nums text-right">
                  {whatsapp.trim()}
                </dd>
              </div>
              {instagram.trim() && (
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4F5565] dark:text-slate-400">Instagram</dt>
                  <dd className="text-[#252832] dark:text-slate-200 text-right">
                    {instagram.trim()}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-[#4F5565] dark:text-slate-400">Layanan</dt>
                <dd className="font-semibold text-[#05060A] dark:text-white text-right">
                  {selectedService.name}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4F5565] dark:text-slate-400">Jadwal</dt>
                <dd className="font-medium text-[#05060A] dark:text-white text-right">
                  {formatIndonesianDate(selectedDate)} ·{' '}
                  <span className="font-mono text-[#243BFF] dark:text-[#8EA0FF] tabular-nums">
                    {selectedTime} WITA
                  </span>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4F5565] dark:text-slate-400">Catatan</dt>
                <dd className="text-[#252832] dark:text-slate-300 text-right max-w-[60%]">
                  {notes.trim()}
                </dd>
              </div>
              <div className="pt-3 border-t border-black/10 dark:border-white/10 flex justify-between gap-4 items-baseline">
                <dt className="text-[#252832] dark:text-slate-300 font-semibold">
                  Total Estimasi
                </dt>
                <dd className="font-mono text-xl font-bold text-[#243BFF] dark:text-[#8EA0FF] tabular-nums">
                  {formatRupiah(selectedService.price)}
                </dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-col-reverse sm:flex-row gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSummaryModal(false)}
                className="flex-1 rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#101217] py-3 text-sm font-semibold text-[#252832] dark:text-slate-200 transition-colors"
              >
                Ubah Data
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmBooking()}
                className="flex-1 rounded-full bg-[#243BFF] hover:bg-[#1A30E8] disabled:opacity-60 py-3 text-sm font-bold text-white transition-all cobalt-glow"
              >
                {submitting ? 'Menyimpan...' : 'Konfirmasi Reservasi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
