import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Ban,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  Eye,
  FileSpreadsheet,
  LogIn,
  LogOut,
  MessageCircle,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  BARBER_PROFILE,
  BARBER_SERVICES,
  getServiceById,
  type BlockedDateRecord,
  type BookingRecord,
  type BookingStatus,
  type CustomSlotRecord,
  type ServiceId,
} from '../data/catalog';
import {
  buildWhatsAppUrl,
  computeBookingAnalytics,
  formatIndonesianDate,
  formatLocalDateISO,
  formatRupiah,
  toSlotKey,
} from '../utils/bookingLogic';

interface AdminDashboardProps {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  isPreviewMode: boolean;
  bookings: BookingRecord[];
  blockedDates: BlockedDateRecord[];
  customSlots: CustomSlotRecord[];
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnablePreviewMode: () => void;
  onExitPreviewMode: () => void;
  onBackToSite: () => void;
  onUpdateStatus: (booking: BookingRecord, status: BookingStatus) => Promise<void>;
  onEditBooking: (
    booking: BookingRecord,
    updates: { date: string; time: string; serviceId: ServiceId; notes: string }
  ) => Promise<void>;
  onDeleteBooking: (booking: BookingRecord) => Promise<void>;
  onAddCustomSlot: (date: string, time: string) => Promise<void>;
  onRemoveCustomSlot: (slotKey: string) => Promise<void>;
  onBlockDate: (date: string, reason: string) => Promise<void>;
  onUnblockDate: (date: string) => Promise<void>;
}

interface IntegrationStatusData {
  sheetsConfigured: boolean;
  whatsappConfigured: boolean;
  whatsappProvider: string;
  adminWhatsapp: string;
  instagramGraphConfigured: boolean;
}

const STATUS_OPTIONS: BookingStatus[] = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];

function statusTextColor(status: BookingStatus): string {
  switch (status) {
    case 'Pending':
      return 'text-amber-600 dark:text-amber-300';
    case 'Confirmed':
      return 'text-[#1630E8] dark:text-[#8EA0FF]';
    case 'Completed':
      return 'text-emerald-600 dark:text-emerald-300';
    case 'Cancelled':
      return 'text-red-600 dark:text-red-300';
  }
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  authReady,
  user,
  isAdmin,
  isPreviewMode,
  bookings,
  blockedDates,
  customSlots,
  onSignInGoogle,
  onSignOut,
  onEnablePreviewMode,
  onExitPreviewMode,
  onBackToSite,
  onUpdateStatus,
  onEditBooking,
  onDeleteBooking,
  onAddCustomSlot,
  onRemoveCustomSlot,
  onBlockDate,
  onUnblockDate,
}) => {
  const todayIso = formatLocalDateISO(new Date());

  const [activeTab, setActiveTab] = useState<'overview' | 'bookings' | 'schedule' | 'integrations'>(
    'overview'
  );
  const [statusFilter, setStatusFilter] = useState<'Semua' | BookingStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatusData | null>(null);

  const [newSlotDate, setNewSlotDate] = useState(todayIso);
  const [newSlotTime, setNewSlotTime] = useState('21:00');
  const [blockDateInput, setBlockDateInput] = useState(todayIso);
  const [blockReasonInput, setBlockReasonInput] = useState('');

  const [editingBooking, setEditingBooking] = useState<BookingRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editServiceId, setEditServiceId] = useState<ServiceId>('haircut');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!isAdmin && !isPreviewMode) return;
    fetch('/api/integrations/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: IntegrationStatusData | null) => {
        if (data) setIntegrationStatus(data);
      })
      .catch(() => {
        // Ignore non-critical status check errors
      });
  }, [isAdmin, isPreviewMode]);

  const analytics = useMemo(
    () => computeBookingAnalytics(bookings, todayIso),
    [bookings, todayIso]
  );

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'Semua' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.fullName.toLowerCase().includes(q) ||
        b.bookingCode.toLowerCase().includes(q) ||
        b.whatsapp.toLowerCase().includes(q) ||
        b.serviceName.toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  const showToast = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3200);
  };

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await onSignInGoogle();
    } catch {
      setAuthError('Login Google dibatalkan atau gagal. Silakan coba kembali.');
    } finally {
      setSigningIn(false);
    }
  };

  const openEditModal = (booking: BookingRecord) => {
    setEditingBooking(booking);
    setEditDate(booking.date);
    setEditTime(booking.time);
    setEditServiceId(booking.serviceId);
    setEditNotes(booking.notes);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    setSavingEdit(true);
    try {
      await onEditBooking(editingBooking, {
        date: editDate,
        time: editTime,
        serviceId: editServiceId,
        notes: editNotes,
      });
      setEditingBooking(null);
      showToast(`Reservasi ${editingBooking.bookingCode} berhasil diperbarui.`);
    } catch {
      showToast('Gagal memperbarui reservasi.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddSlotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlotDate || !/^\d{2}:\d{2}$/.test(newSlotTime)) return;
    try {
      await onAddCustomSlot(newSlotDate, newSlotTime);
      showToast(`Slot ekstra ${newSlotTime} WITA pada ${newSlotDate} ditambahkan.`);
    } catch {
      showToast('Gagal menambahkan slot baru.');
    }
  };

  const handleBlockDateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockDateInput) return;
    try {
      await onBlockDate(blockDateInput, blockReasonInput || 'Jadwal libur kapster @saannbi');
      setBlockReasonInput('');
      showToast(`Tanggal ${blockDateInput} berhasil diblokir.`);
    } catch {
      showToast('Gagal memblokir tanggal.');
    }
  };

  // === ADMIN AUTHENTICATION GATE ===
  if (!isAdmin && !isPreviewMode) {
    return (
      <main className="min-h-screen bg-white dark:bg-black pt-24 pb-16 px-4 sm:px-6 flex items-center justify-center transition-colors">
        <div className="w-full max-w-md luxury-card rounded-2xl p-8">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F5565] dark:text-slate-400 hover:text-[#05060A] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Kembali ke Website
          </button>

          <div className="mt-6 flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#1630E8]/12 border border-[#1630E8]/30 text-[#1630E8] dark:text-[#8EA0FF]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[#1630E8] dark:text-[#8EA0FF]">
                Akses Terbatas · {BARBER_PROFILE.handle}
              </p>
              <h1 className="font-display text-2xl font-bold text-[#05060A] dark:text-white">
                Login Dashboard Admin
              </h1>
            </div>
          </div>

          <p className="mt-4 text-sm text-[#4F5565] dark:text-slate-400 leading-relaxed">
            Masuk dengan akun Google terdaftar untuk mengelola reservasi pelanggan secara real-time, membuka slot ekstra, memblokir tanggal libur, serta memantau integrasi Google Spreadsheet & WhatsApp.
          </p>

          {!authReady ? (
            <div className="mt-6 h-12 rounded-xl bg-[#EBECEF] dark:bg-[#171920] animate-pulse" />
          ) : user && !isAdmin ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                Akun <strong>{user.email}</strong> tidak memiliki izin admin untuk dashboard ini.
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-black/12 dark:border-white/14 bg-white dark:bg-[#101217] py-3 text-sm font-semibold text-[#05060A] dark:text-white"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Keluar & Ganti Akun
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              {authError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {authError}
                </p>
              )}

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleLogin()}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#1630E8] to-[#3B50F6] hover:from-[#1228CC] hover:to-[#2E42E8] disabled:opacity-60 px-5 py-3.5 text-sm font-bold text-white transition-all cobalt-glow"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {signingIn ? 'Menghubungkan...' : 'Masuk dengan Google Admin'}
              </button>

              <button
                type="button"
                onClick={onEnablePreviewMode}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-black/12 dark:border-white/14 bg-white dark:bg-[#101217] hover:border-[#1630E8] dark:hover:border-[#6E85FF] px-5 py-3 text-xs font-semibold text-[#252832] dark:text-slate-300 transition-colors"
              >
                <Eye className="h-4 w-4 text-[#1630E8] dark:text-[#8EA0FF]" aria-hidden="true" />
                Buka Mode Preview Admin (Simulasi Lokal)
              </button>
            </div>
          )}
        </div>
      </main>
    );
  }

  // === ADMIN DASHBOARD WORKSPACE ===
  return (
    <main className="min-h-screen bg-white dark:bg-black pt-24 pb-12 transition-colors">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        {/* Top Workspace Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-black/10 dark:border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#4F5565] dark:text-slate-400">
              <button
                type="button"
                onClick={onBackToSite}
                className="hover:text-[#05060A] dark:hover:text-white transition-colors font-semibold"
              >
                SAANBI
              </button>
              <span aria-hidden="true">/</span>
              <span className="text-[#1630E8] dark:text-[#8EA0FF] font-semibold">
                Dashboard Admin {isPreviewMode ? '· Mode Preview Lokal' : `· ${user?.email}`}
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#05060A] dark:text-white">
              Manajemen Jadwal & Reservasi
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isPreviewMode ? (
              <button
                type="button"
                onClick={onExitPreviewMode}
                className="inline-flex items-center gap-2 rounded-xl border border-black/12 dark:border-white/14 bg-white dark:bg-[#101217] px-4 py-2 text-xs font-semibold text-[#252832] dark:text-slate-200 hover:border-[#1630E8] dark:hover:border-[#6E85FF] transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5 text-[#1630E8] dark:text-[#8EA0FF]" aria-hidden="true" />
                Login Admin Asli
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-2 rounded-xl border border-black/12 dark:border-white/14 bg-white dark:bg-[#101217] px-4 py-2 text-xs font-semibold text-[#252832] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar
              </button>
            )}
          </div>
        </div>

        {/* Action Feedback Banner */}
        {actionNotice && (
          <div
            role="status"
            className="mt-5 rounded-xl border border-[#1630E8]/40 bg-[#1630E8]/10 px-4 py-3 text-xs font-semibold text-[#1630E8] dark:text-[#8EA0FF]"
          >
            {actionNotice}
          </div>
        )}

        {/* Workspace Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Navigasi Dashboard Admin"
          className="mt-6 flex flex-wrap items-center gap-1 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#101217] p-1 w-fit"
        >
          {(
            [
              { id: 'overview', label: 'Statistik & Grafik' },
              { id: 'bookings', label: `Daftar Booking (${bookings.length})` },
              { id: 'schedule', label: 'Slot & Blokir Tanggal' },
              { id: 'integrations', label: 'Sheets & WhatsApp' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[#1630E8] text-white cobalt-glow-subtle'
                  : 'text-[#4F5565] dark:text-slate-400 hover:text-[#05060A] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* KPI Strip */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="luxury-card rounded-2xl p-5">
            <p className="text-xs text-[#4F5565] dark:text-slate-400">Total Reservasi</p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#05060A] dark:text-white tabular-nums">
              {analytics.total}
            </p>
            <p className="mt-1 text-xs text-[#4F5565] dark:text-slate-400 font-mono tabular-nums">
              {analytics.completed} selesai · {analytics.cancelled} batal
            </p>
          </div>
          <div className="luxury-card rounded-2xl p-5">
            <p className="text-xs text-[#4F5565] dark:text-slate-400">Menunggu Konfirmasi</p>
            <p className="mt-2 font-mono text-2xl font-bold text-amber-600 dark:text-amber-300 tabular-nums">
              {analytics.pending}
            </p>
            <p className="mt-1 text-xs text-[#4F5565] dark:text-slate-400">Status Pending</p>
          </div>
          <div className="luxury-card rounded-2xl p-5">
            <p className="text-xs text-[#4F5565] dark:text-slate-400">Terkonfirmasi Aktif</p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#1630E8] dark:text-[#8EA0FF] tabular-nums">
              {analytics.confirmed}
            </p>
            <p className="mt-1 text-xs text-[#4F5565] dark:text-slate-400">Status Confirmed</p>
          </div>
          <div className="luxury-card rounded-2xl p-5">
            <p className="text-xs text-[#4F5565] dark:text-slate-400">Estimasi Pendapatan</p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#05060A] dark:text-white tabular-nums">
              {formatRupiah(analytics.estimatedRevenue)}
            </p>
            <p className="mt-1 text-xs text-[#4F5565] dark:text-slate-400">Di luar booking batal</p>
          </div>
        </div>

        {/* === TAB 1: OVERVIEW CHARTS === */}
        {activeTab === 'overview' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="luxury-card rounded-2xl p-6">
              <div className="flex items-baseline justify-between mb-6">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#05060A] dark:text-white">
                    Grafik Booking Mingguan
                  </h2>
                  <p className="text-xs text-[#4F5565] dark:text-slate-400 mt-0.5">
                    Distribusi jumlah reservasi aktif 7 hari
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#1630E8] dark:text-[#8EA0FF]">
                  Harian
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.weeklySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#64748B" strokeOpacity={0.22} vertical={false} />
                    <XAxis dataKey="label" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0A1230',
                        borderColor: '#1E2B61',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#F8FAFF',
                      }}
                    />
                    <Bar dataKey="bookings" name="Booking" fill="#1630E8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="luxury-card rounded-2xl p-6">
              <div className="flex items-baseline justify-between mb-6">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#05060A] dark:text-white">
                    Grafik Booking Bulanan
                  </h2>
                  <p className="text-xs text-[#4F5565] dark:text-slate-400 mt-0.5">
                    Tren reservasi aktif 6 bulan terakhir
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#1630E8] dark:text-[#8EA0FF]">
                  6 Bulan
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.monthlySeries}>
                    <defs>
                      <linearGradient id="saanbiCobaltFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B50F6" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#3B50F6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#64748B" strokeOpacity={0.22} vertical={false} />
                    <XAxis dataKey="label" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0A1230',
                        borderColor: '#1E2B61',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#F8FAFF',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="bookings"
                      name="Total Booking"
                      stroke="#3B50F6"
                      strokeWidth={2}
                      fill="url(#saanbiCobaltFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* === TAB 2: BOOKINGS MANAGEMENT TABLE === */}
        {activeTab === 'bookings' && (
          <div className="mt-6 luxury-card rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-black/10 dark:border-white/10">
              <div className="relative flex-1 max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <label htmlFor="admin-booking-search" className="sr-only">
                  Cari booking
                </label>
                <input
                  id="admin-booking-search"
                  type="search"
                  placeholder="Cari nama, kode SNB, atau nomor WA..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] pl-10 pr-4 py-2.5 text-xs sm:text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 focus:border-[#1630E8] dark:focus:border-[#6E85FF] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(['Semua', ...STATUS_OPTIONS] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === st
                        ? 'bg-[#1630E8] text-white'
                        : 'border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] text-[#4F5565] dark:text-slate-400'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="py-14 text-center">
                <p className="font-display text-lg font-bold text-[#05060A] dark:text-white">
                  Belum ada data booking yang cocok
                </p>
                <p className="mt-1 text-xs text-[#4F5565] dark:text-slate-400">
                  Reservasi baru dari pelanggan akan muncul otomatis di sini secara real-time.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="border-b border-black/10 dark:border-white/10 text-xs text-[#4F5565] dark:text-slate-400">
                      <th className="py-3 pr-4 font-semibold">Kode & Jadwal</th>
                      <th className="py-3 px-4 font-semibold">Pelanggan</th>
                      <th className="py-3 px-4 font-semibold">Layanan</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 pl-4 text-right font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E9F7]/80 dark:divide-[#1B2654]/80 text-sm">
                    {filteredBookings.map((booking) => (
                      <tr
                        key={booking.id}
                        className="hover:bg-[#F6F7F9] dark:hover:bg-black/60 transition-colors"
                      >
                        <td className="py-3.5 pr-4 align-top">
                          <p className="font-mono text-xs font-bold text-[#1630E8] dark:text-[#8EA0FF] tabular-nums">
                            {booking.bookingCode}
                          </p>
                          <p className="mt-1 font-mono text-xs text-[#2C303D] dark:text-slate-300 tabular-nums">
                            {booking.date} · {booking.time} WITA
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <p className="font-semibold text-[#05060A] dark:text-white">
                            {booking.fullName}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-[#4F5565] dark:text-slate-400 tabular-nums">
                            {booking.whatsapp}
                            {booking.instagram ? ` · ${booking.instagram}` : ''}
                          </p>
                          {booking.notes && (
                            <p className="mt-1 text-xs text-[#4F5565] dark:text-slate-400 max-w-xs truncate">
                              Catatan: {booking.notes}
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <p className="font-semibold text-[#05060A] dark:text-white">
                            {booking.serviceName}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-[#4F5565] dark:text-slate-400 tabular-nums">
                            {formatRupiah(booking.price)}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <label htmlFor={`status-${booking.id}`} className="sr-only">
                            Ubah status {booking.fullName}
                          </label>
                          <select
                            id={`status-${booking.id}`}
                            value={booking.status}
                            onChange={(e) => {
                              const next = e.target.value as BookingStatus;
                              void onUpdateStatus(booking, next).then(() =>
                                showToast(`Status ${booking.bookingCode} diubah ke ${next}.`)
                              );
                            }}
                            className={`rounded-lg border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-2.5 py-1.5 text-xs font-semibold focus:border-[#1630E8] dark:focus:border-[#6E85FF] focus:outline-none ${statusTextColor(
                              booking.status
                            )}`}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option
                                key={opt}
                                value={opt}
                                className="text-[#05060A] dark:text-white bg-white dark:bg-[#0B0C10]"
                              >
                                {opt}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3.5 pl-4 align-top text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={buildWhatsAppUrl(booking, booking.whatsapp.replace(/\D/g, ''))}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Hubungi WhatsApp ${booking.fullName}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] text-[#2C303D] dark:text-slate-300 hover:border-[#1630E8] hover:text-[#1630E8] dark:hover:text-[#8EA0FF]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              aria-label={`Edit reservasi ${booking.fullName}`}
                              onClick={() => openEditModal(booking)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] text-[#2C303D] dark:text-slate-300 hover:border-[#1630E8] dark:hover:border-[#6E85FF]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus reservasi ${booking.fullName}`}
                              onClick={() =>
                                void onDeleteBooking(booking).then(() =>
                                  showToast(`Booking ${booking.bookingCode} dihapus.`)
                                )
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] text-slate-500 hover:border-red-500 hover:text-red-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* === TAB 3: SCHEDULE & BLOCKED DATES MANAGER === */}
        {activeTab === 'schedule' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="luxury-card rounded-2xl p-6">
              <div className="flex items-center gap-2.5">
                <CalendarPlus className="h-5 w-5 text-[#1630E8] dark:text-[#8EA0FF]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#05060A] dark:text-white">
                  Tambah Slot Jam Baru
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#4F5565] dark:text-slate-400">
                Buka slot tambahan di luar jam reguler (misal 09:00 atau 21:00 WITA) untuk tanggal tertentu.
              </p>

              <form onSubmit={handleAddSlotSubmit} className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="admin-slot-date" className="block text-xs text-[#4F5565] dark:text-slate-400 mb-1.5">
                    Tanggal
                  </label>
                  <input
                    id="admin-slot-date"
                    type="date"
                    min={todayIso}
                    required
                    value={newSlotDate}
                    onChange={(e) => setNewSlotDate(e.target.value)}
                    className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 font-mono text-xs text-[#05060A] dark:text-white tabular-nums dark:[color-scheme:dark]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-slot-time" className="block text-xs text-[#4F5565] dark:text-slate-400 mb-1.5">
                    Jam (HH:MM)
                  </label>
                  <input
                    id="admin-slot-time"
                    type="time"
                    required
                    value={newSlotTime}
                    onChange={(e) => setNewSlotTime(e.target.value)}
                    className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 font-mono text-xs text-[#05060A] dark:text-white tabular-nums dark:[color-scheme:dark]"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#1630E8] hover:bg-[#1127C7] py-2.5 px-4 text-xs font-bold text-white transition-colors"
                  >
                    Tambah Slot
                  </button>
                </div>
              </form>

              <div className="mt-6 pt-5 border-t border-black/10 dark:border-white/10">
                <p className="text-xs font-semibold text-[#252832] dark:text-slate-300 mb-3">
                  Daftar Slot Ekstra Aktif ({customSlots.length})
                </p>
                {customSlots.length === 0 ? (
                  <p className="text-xs text-[#4F5565] dark:text-slate-400">Belum ada slot tambahan.</p>
                ) : (
                  <ul className="space-y-2">
                    {customSlots.map((slot) => (
                      <li
                        key={slot.slotKey}
                        className="flex items-center justify-between rounded-xl border border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-mono text-[#05060A] dark:text-white tabular-nums">
                          {slot.date} ·{' '}
                          <strong className="text-[#1630E8] dark:text-[#8EA0FF]">
                            {slot.time} WITA
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void onRemoveCustomSlot(slot.slotKey).then(() =>
                              showToast(`Slot ekstra ${slot.time} pada ${slot.date} dihapus.`)
                            )
                          }
                          className="text-[#4F5565] hover:text-red-500 font-semibold"
                        >
                          Hapus
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="luxury-card rounded-2xl p-6">
              <div className="flex items-center gap-2.5">
                <Ban className="h-5 w-5 text-red-500" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#05060A] dark:text-white">
                  Blokir Tanggal Tertentu
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#4F5565] dark:text-slate-400">
                Pelanggan tidak akan bisa memilih atau mengirim booking pada tanggal yang diblokir.
              </p>

              <form onSubmit={handleBlockDateSubmit} className="mt-5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="admin-block-date" className="block text-xs text-[#4F5565] dark:text-slate-400 mb-1.5">
                      Pilih Tanggal
                    </label>
                    <input
                      id="admin-block-date"
                      type="date"
                      min={todayIso}
                      required
                      value={blockDateInput}
                      onChange={(e) => setBlockDateInput(e.target.value)}
                      className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 font-mono text-xs text-[#05060A] dark:text-white tabular-nums dark:[color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-block-reason" className="block text-xs text-[#4F5565] dark:text-slate-400 mb-1.5">
                      Alasan / Keterangan
                    </label>
                    <input
                      id="admin-block-reason"
                      type="text"
                      maxLength={120}
                      placeholder="Contoh: Libur / Workshop"
                      value={blockReasonInput}
                      onChange={(e) => setBlockReasonInput(e.target.value)}
                      className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 text-xs text-[#05060A] dark:text-white placeholder:text-slate-400"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl border border-red-500/50 bg-red-600/15 hover:bg-red-600/25 py-2.5 px-4 text-xs font-semibold text-red-700 dark:text-red-300 transition-colors"
                >
                  Blokir Tanggal Ini
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-black/10 dark:border-white/10">
                <p className="text-xs font-semibold text-[#252832] dark:text-slate-300 mb-3">
                  Tanggal Diblokir ({blockedDates.length})
                </p>
                {blockedDates.length === 0 ? (
                  <p className="text-xs text-[#4F5565] dark:text-slate-400">Tidak ada tanggal yang sedang diblokir.</p>
                ) : (
                  <ul className="space-y-2">
                    {blockedDates.map((item) => (
                      <li
                        key={item.date}
                        className="flex items-center justify-between gap-3 rounded-xl border border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-mono font-semibold text-[#05060A] dark:text-white tabular-nums">
                            {formatIndonesianDate(item.date)}
                          </p>
                          <p className="text-[#4F5565] dark:text-slate-400 mt-0.5">
                            {item.reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void onUnblockDate(item.date).then(() =>
                              showToast(`Blokir tanggal ${item.date} dibuka.`)
                            )
                          }
                          className="text-[#1630E8] dark:text-[#8EA0FF] hover:underline font-semibold whitespace-nowrap shrink-0"
                        >
                          Buka Blokir
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* === TAB 4: GOOGLE SHEETS & WHATSAPP INTEGRATIONS === */}
        {activeTab === 'integrations' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="luxury-card rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-5 w-5 text-[#1630E8] dark:text-[#8EA0FF]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-[#05060A] dark:text-white">
                    Google Spreadsheet (Apps Script)
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#252832] dark:text-slate-300">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      integrationStatus?.sheetsConfigured ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  />
                  {integrationStatus?.sheetsConfigured ? 'Terhubung' : 'Siap Konfigurasi'}
                </span>
              </div>
              <p className="mt-3 text-xs text-[#4F5565] dark:text-slate-400 leading-relaxed">
                Setiap reservasi baru otomatis dikirim ke Google Apps Script dengan kolom:
                <span className="block mt-1.5 font-mono text-[11px] text-[#05060A] dark:text-white">
                  Timestamp · Nama · WhatsApp · Tanggal Reservasi · Jam Reservasi · Layanan · Catatan
                </span>
              </p>
              <ol className="mt-4 space-y-1.5 text-xs text-[#4F5565] dark:text-slate-400 list-decimal list-inside">
                <li>Deploy skrip di <code className="font-mono text-[#1630E8] dark:text-[#8EA0FF]">google-apps-script/Code.gs</code> sebagai Web App di Google Sheets.</li>
                <li>Masukkan Web App URL ke secret server <code className="font-mono">GOOGLE_SHEETS_WEBHOOK_URL</code>.</li>
              </ol>
            </div>

            <div className="luxury-card rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <MessageCircle className="h-5 w-5 text-[#1630E8] dark:text-[#8EA0FF]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-[#05060A] dark:text-white">
                    Notifikasi WhatsApp Admin
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#252832] dark:text-slate-300">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      integrationStatus?.whatsappConfigured ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  />
                  {integrationStatus?.whatsappConfigured
                    ? `Aktif (${integrationStatus.whatsappProvider.toUpperCase()})`
                    : 'Siap Konfigurasi'}
                </span>
              </div>
              <p className="mt-3 text-xs text-[#4F5565] dark:text-slate-400 leading-relaxed">
                Nomor admin tujuan:{' '}
                <strong className="font-mono text-[#05060A] dark:text-white">
                  {integrationStatus?.adminWhatsapp ?? BARBER_PROFILE.adminWhatsappLocal}
                </strong>
                . Mendukung pengiriman otomatis via Fonnte, Wablas, maupun Twilio melalui secret server.
              </p>
              <p className="mt-3 text-xs text-[#4F5565] dark:text-slate-400">
                Instagram Graph API:{' '}
                <strong className="text-[#05060A] dark:text-white">
                  {integrationStatus?.instagramGraphConfigured
                    ? 'Token Aktif (Live Feed)'
                    : 'Mode Kurasi @saannbi (Atur INSTAGRAM_ACCESS_TOKEN untuk live sync)'}
                </strong>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Edit Booking Modal */}
      {editingBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-booking-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md luxury-card rounded-2xl p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-black/10 dark:border-white/10">
              <div>
                <p className="font-mono text-xs font-bold text-[#1630E8] dark:text-[#8EA0FF]">
                  {editingBooking.bookingCode}
                </p>
                <h3
                  id="edit-booking-title"
                  className="font-display text-xl font-bold text-[#05060A] dark:text-white"
                >
                  Edit Reservasi — {editingBooking.fullName}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Tutup modal edit reservasi"
                onClick={() => setEditingBooking(null)}
                className="p-1.5 rounded-lg text-[#4F5565] hover:text-[#05060A] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-date" className="block text-xs text-[#4F5565] dark:text-slate-400 mb-1.5">
                    Tanggal
                  </label>
                  <input
                    id="edit-date"
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 font-mono text-xs text-[#05060A] dark:text-white dark:[color-scheme:dark]"
                  />
                </div>
                <div>
                  <label htmlFor="edit-time" className="block text-xs text-[#4F5565] dark:text-slate-400 mb-1.5">
                    Jam
                  </label>
                  <input
                    id="edit-time"
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 font-mono text-xs text-[#05060A] dark:text-white dark:[color-scheme:dark]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-service" className="block text-xs text-[#4F5565] dark:text-slate-400 mb-1.5">
                  Layanan
                </label>
                <select
                  id="edit-service"
                  value={editServiceId}
                  onChange={(e) => setEditServiceId(e.target.value as ServiceId)}
                  className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 text-xs text-[#05060A] dark:text-white"
                >
                  {BARBER_SERVICES.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name} ({formatRupiah(svc.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-notes" className="block text-xs text-[#4F5565] dark:text-slate-400 mb-1.5">
                  Catatan
                </label>
                <textarea
                  id="edit-notes"
                  rows={3}
                  maxLength={300}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-black/12 dark:border-white/14 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 text-xs text-[#05060A] dark:text-white resize-none"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setEditingBooking(null)}
                  className="flex-1 rounded-xl border border-black/12 dark:border-white/14 bg-white dark:bg-[#101217] py-2.5 text-xs font-semibold text-[#252832] dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 rounded-xl bg-[#1630E8] hover:bg-[#1127C7] py-2.5 text-xs font-bold text-white"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};

export function applyLocalBookingEdit(
  booking: BookingRecord,
  updates: { date: string; time: string; serviceId: ServiceId; notes: string }
): BookingRecord {
  const svc = getServiceById(updates.serviceId);
  return {
    ...booking,
    date: updates.date,
    time: updates.time,
    slotKey: toSlotKey(updates.date, updates.time),
    serviceId: svc.id,
    serviceName: svc.name,
    price: svc.price,
    durationMinutes: svc.durationMinutes,
    notes: updates.notes.trim().slice(0, 300),
    updatedAtIso: new Date().toISOString(),
  };
}
