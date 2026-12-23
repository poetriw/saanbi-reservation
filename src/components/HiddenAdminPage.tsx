import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock3,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Moon,
  RefreshCw,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Table2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BarberService,
  BlockedDateRecord,
  CustomSlotRecord,
  PublicSlotRecord,
} from '../data/catalog';
import type { ThemeMode } from '../hooks/useTheme';
import {
  ApiRequestError,
  createAdminService,
  deleteAdminService,
  fetchAdminReservations,
  fetchAdminSchedule,
  mutateAdminSchedule,
  updateAdminReservationStatus,
  updateAdminService,
  type AdminSchedulePayload,
  type ReservationRecord,
  type ReservationStatus,
  type ServiceMutationPayload,
} from '../lib/reservationsApi';
import {
  filterReservations,
  formatReservationTimestamp,
  groupReservationsByDateAndTime,
} from '../utils/adminSchedule';
import { formatIndonesianDate, formatLocalDateISO } from '../utils/bookingLogic';
import { AdminAvailabilityPanel } from './admin/AdminAvailabilityPanel';
import { AdminServicesPanel } from './admin/AdminServicesPanel';
import { SaanbiLogo } from './SaanbiLogo';

interface AdminCheckResponse {
  ok: boolean;
  authenticated: boolean;
  configured: boolean;
  authSource: 'env' | 'runtime_claimed' | 'unconfigured';
  secretKeyConfigured: boolean;
  expiresAt: number | null;
}

interface HiddenAdminPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToPublic: () => void;
}

type DashboardTab = 'table' | 'schedule' | 'availability' | 'services';

function toWaChatUrl(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  const intl = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : digits;
  return `https://wa.me/${intl}`;
}

function formatExpiry(expiresAt: number | null): string {
  if (!expiresAt) return '';
  try {
    return new Date(expiresAt).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

const STATUS_BADGE_MAP: Record<
  ReservationStatus,
  { label: string; classes: string; dot: string }
> = {
  Pending: {
    label: 'Pending',
    classes:
      'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  Confirmed: {
    label: 'Confirmed',
    classes:
      'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  Cancelled: {
    label: 'Cancelled',
    classes:
      'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
};

export const HiddenAdminPage: React.FC<HiddenAdminPageProps> = ({
  theme,
  onToggleTheme,
  onBackToPublic,
}) => {
  const isDark = theme === 'dark';
  const todayIso = useMemo(() => formatLocalDateISO(new Date()), []);

  // Hidden server password-gate states (ADMIN_PASSWORD cookie only, no Google login)
  const [checkingSession, setCheckingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [authSource, setAuthSource] = useState<'env' | 'runtime_claimed' | 'unconfigured'>('env');
  const [expiresAt, setExpiresAt] = useState<number | null>(null);

  // Login / initial setup form states (never holds any hardcoded password)
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // PostgreSQL reservations, schedule & services state
  const [loadingRows, setLoadingRows] = useState(false);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [publicSlots, setPublicSlots] = useState<PublicSlotRecord[]>([]);
  const [blockedDates, setBlockedDates] = useState<BlockedDateRecord[]>([]);
  const [customSlots, setCustomSlots] = useState<CustomSlotRecord[]>([]);
  const [services, setServices] = useState<BarberService[]>([]);
  const [mutatingSchedule, setMutatingSchedule] = useState(false);
  const [mutatingServices, setMutatingServices] = useState(false);
  const [dbUnconfigured, setDbUnconfigured] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  // View tab, filters & row mutations
  const [activeTab, setActiveTab] = useState<DashboardTab>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReservationStatus>('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [updatingRowId, setUpdatingRowId] = useState<string | null>(null);

  // Enforce <meta name="robots" content="noindex, nofollow"> on the hidden admin route
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Kelola Reservasi · SAANBI';

    let createdTag = false;
    let prevContent: string | null = null;
    let robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;

    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
      createdTag = true;
    } else {
      prevContent = robotsMeta.getAttribute('content');
    }
    robotsMeta.setAttribute('content', 'noindex, nofollow');

    return () => {
      document.title = prevTitle;
      if (!robotsMeta) return;
      if (createdTag) {
        robotsMeta.remove();
      } else if (prevContent !== null) {
        robotsMeta.setAttribute('content', prevContent);
      } else {
        robotsMeta.removeAttribute('content');
      }
    };
  }, []);

  const verifySession = useCallback(async () => {
    setCheckingSession(true);
    try {
      const res = await fetch('/api/admin-check', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        setAuthenticated(false);
        return;
      }
      const data = (await res.json()) as AdminCheckResponse;
      setConfigured(Boolean(data.configured));
      setAuthSource(data.authSource);
      setExpiresAt(data.expiresAt ?? null);
      setAuthenticated(Boolean(data.authenticated));
    } catch {
      setAuthenticated(false);
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    void verifySession();
  }, [verifySession]);

  const loadDashboardData = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingRows(true);
    }
    setDashboardError(null);
    try {
      const [rows, sched] = await Promise.all([
        fetchAdminReservations(),
        fetchAdminSchedule(),
      ]);
      setReservations(rows);
      setPublicSlots(sched.publicSlots);
      setBlockedDates(sched.blockedDates);
      setCustomSlots(sched.customSlots);
      setServices(sched.services);
      setDbUnconfigured(false);
      setLastSyncedAt(Date.now());
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 401) {
          setAuthenticated(false);
          setReservations([]);
          setAuthError('Sesi admin sudah berakhir. Silakan masuk kembali.');
          return;
        }
        if (err.code === 'DB_UNCONFIGURED') {
          setDbUnconfigured(true);
          setReservations([]);
          return;
        }
        setDashboardError(err.message);
      } else {
        setDashboardError('Gagal memuat data dari PostgreSQL.');
      }
    } finally {
      if (!silent) {
        setLoadingRows(false);
      }
    }
  }, []);

  // Load dashboard immediately after ADMIN_PASSWORD session is active + periodic sync
  useEffect(() => {
    if (!authenticated) {
      setReservations([]);
      setPublicSlots([]);
      setBlockedDates([]);
      setCustomSlots([]);
      setServices([]);
      setDbUnconfigured(false);
      setLoadingRows(false);
      return;
    }

    void loadDashboardData(false);

    const timer = window.setInterval(() => {
      void loadDashboardData(true);
    }, 30_000);

    return () => window.clearInterval(timer);
  }, [authenticated, loadDashboardData]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);

    try {
      const res = await fetch('/api/admin-login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        expiresAt?: number;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        if (data.code === 'UNCONFIGURED') {
          setConfigured(false);
          setAuthSource('unconfigured');
        }
        setAuthError(data.error || 'Gagal memverifikasi password.');
        return;
      }

      setPasswordInput('');
      setExpiresAt(data.expiresAt ?? null);
      setAuthenticated(true);
    } catch {
      setAuthError('Koneksi ke server gagal. Silakan coba lagi.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleInitialSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (passwordInput.length < 6) {
      setAuthError('Password minimal 6 karakter.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Konfirmasi password tidak cocok.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin-setup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        expiresAt?: number;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setAuthError(data.error || 'Gagal menyimpan password awal.');
        return;
      }

      setPasswordInput('');
      setConfirmPasswordInput('');
      setConfigured(true);
      setAuthSource('runtime_claimed');
      setExpiresAt(data.expiresAt ?? null);
      setAuthenticated(true);
    } catch {
      setAuthError('Koneksi ke server gagal.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin-logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
    } finally {
      setAuthenticated(false);
      setReservations([]);
      setDbUnconfigured(false);
      setExpiresAt(null);
      setPasswordInput('');
      setDashboardError(null);
      setLastSyncedAt(null);
    }
  };

  const handleUpdateStatus = async (
    row: ReservationRecord,
    nextStatus: ReservationStatus
  ) => {
    if (row.status === nextStatus) return;
    setUpdatingRowId(row.id);
    setDashboardError(null);

    try {
      const updated = await updateAdminReservationStatus(row.id, nextStatus);
      setReservations((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      // Sync schedule slots whenever reservation status changes (e.g. Cancelled <-> active)
      try {
        const sched = await fetchAdminSchedule();
        setPublicSlots(sched.publicSlots);
        setBlockedDates(sched.blockedDates);
        setCustomSlots(sched.customSlots);
        setServices(sched.services);
      } catch {
        // Non-fatal: periodic poll reconciles schedule
      }
      setLastSyncedAt(Date.now());
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 401) {
          setAuthenticated(false);
          setAuthError('Sesi admin sudah berakhir. Silakan masuk kembali.');
          return;
        }
        setDashboardError(err.message);
      } else {
        setDashboardError('Gagal memperbarui status reservasi di PostgreSQL. Coba lagi.');
      }
    } finally {
      setUpdatingRowId(null);
    }
  };

  const handleMutateSchedule = async (payload: AdminSchedulePayload) => {
    setMutatingSchedule(true);
    setDashboardError(null);
    try {
      const sched = await mutateAdminSchedule(payload);
      setPublicSlots(sched.publicSlots);
      setBlockedDates(sched.blockedDates);
      setCustomSlots(sched.customSlots);
      setServices(sched.services);
      setLastSyncedAt(Date.now());
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setAuthenticated(false);
        setAuthError('Sesi admin sudah berakhir. Silakan masuk kembali.');
        return;
      }
      setDashboardError(err instanceof Error ? err.message : 'Gagal memperbarui jadwal ketersediaan.');
    } finally {
      setMutatingSchedule(false);
    }
  };

  const handleCreateService = async (payload: ServiceMutationPayload) => {
    setMutatingServices(true);
    setDashboardError(null);
    try {
      const next = await createAdminService(payload);
      setServices(next);
      setLastSyncedAt(Date.now());
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setAuthenticated(false);
        setAuthError('Sesi admin sudah berakhir. Silakan masuk kembali.');
        return;
      }
      throw err;
    } finally {
      setMutatingServices(false);
    }
  };

  const handleUpdateService = async (id: string, payload: ServiceMutationPayload) => {
    setMutatingServices(true);
    setDashboardError(null);
    try {
      const next = await updateAdminService(id, payload);
      setServices(next);
      setLastSyncedAt(Date.now());
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setAuthenticated(false);
        setAuthError('Sesi admin sudah berakhir. Silakan masuk kembali.');
        return;
      }
      throw err;
    } finally {
      setMutatingServices(false);
    }
  };

  const handleDeleteService = async (id: string) => {
    setMutatingServices(true);
    setDashboardError(null);
    try {
      const next = await deleteAdminService(id);
      setServices(next);
      setLastSyncedAt(Date.now());
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setAuthenticated(false);
        setAuthError('Sesi admin sudah berakhir. Silakan masuk kembali.');
        return;
      }
      throw err;
    } finally {
      setMutatingServices(false);
    }
  };

  // Summary metrics across all reservations
  const metrics = useMemo(() => {
    const total = reservations.length;
    const pending = reservations.filter((r) => r.status === 'Pending').length;
    const confirmed = reservations.filter((r) => r.status === 'Confirmed').length;
    const cancelled = reservations.filter((r) => r.status === 'Cancelled').length;
    return { total, pending, confirmed, cancelled };
  }, [reservations]);

  const filteredReservations = useMemo(
    () =>
      filterReservations(reservations, {
        searchQuery,
        statusFilter,
        dateFilter,
      }),
    [reservations, searchQuery, statusFilter, dateFilter]
  );

  const groupedSchedule = useMemo(
    () => groupReservationsByDateAndTime(filteredReservations, todayIso),
    [filteredReservations, todayIso]
  );

  return (
    <div className="min-h-screen bg-white text-[#05060A] dark:bg-black dark:text-white flex flex-col transition-colors duration-300">
      {/* Minimal Top Bar without public nav noise */}
      <header className="sticky top-0 z-30 h-16 border-b border-black/10 dark:border-white/10 bg-white/90 dark:bg-black/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center text-[#05060A] dark:text-white">
              <SaanbiLogo className="h-8 w-8" />
            </span>
            <div className="leading-tight">
              <p className="font-display text-sm sm:text-base font-extrabold tracking-tight whitespace-nowrap">
                SAANBI PANEL
              </p>
              <p className="hidden sm:block font-mono text-[11px] text-[#4F5565] dark:text-white/55">
                Manajemen Reservasi PostgreSQL
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/12 dark:border-white/15 bg-black/4 dark:bg-white/8 text-[#05060A] dark:text-white hover:bg-black/8 dark:hover:bg-white/14 transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onBackToPublic}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/12 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#05060A] dark:text-white hover:border-[#243BFF] dark:hover:border-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Halaman Publik</span>
            </button>

            {authenticated && (
              <button
                type="button"
                data-testid="admin-logout-btn"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#05060A] text-white dark:bg-white dark:text-[#05060A] px-3.5 py-2 text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Logout</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1400px] px-4 sm:px-6 py-6 sm:py-10">
        {checkingSession ? (
          <div className="mx-auto max-w-md py-20 text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#243BFF] border-t-transparent" />
            <p className="mt-4 text-sm text-[#4F5565] dark:text-white/60">
              Memeriksa sesi keamanan...
            </p>
          </div>
        ) : !authenticated ? (
          /* ======================== LOGIN / SETUP GATE ======================== */
          <div className="mx-auto max-w-md py-6 sm:py-12">
            <div className="luxury-card rounded-3xl p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#243BFF]/12 text-[#243BFF] dark:bg-[#243BFF]/20 dark:text-[#8EA0FF]">
                  {configured ? (
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <KeyRound className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#243BFF] dark:text-[#8EA0FF]">
                    Akses Terbatas
                  </p>
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#05060A] dark:text-white">
                    {configured ? 'Masuk Dashboard SAANBI' : 'Atur Password Akses'}
                  </h1>
                </div>
              </div>

              {!configured && (
                <div className="mb-5 rounded-2xl border border-[#243BFF]/30 bg-[#243BFF]/8 dark:bg-[#243BFF]/15 p-3.5 text-xs text-[#252832] dark:text-white/80 leading-relaxed">
                  Environment <code className="font-mono font-semibold">ADMIN_PASSWORD</code> belum diisi pada server ini. Buat password sesi sementara untuk pratinjau, atau atur langsung di Vercel Settings.
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  data-testid="admin-auth-error"
                  className="mb-5 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
                >
                  {authError}
                </div>
              )}

              <form
                onSubmit={configured ? handleLoginSubmit : handleInitialSetupSubmit}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="saanbi-access-password"
                    className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-2"
                  >
                    {configured ? 'Password Akses' : 'Buat Password Baru (min. 6 karakter)'}
                  </label>
                  <div className="relative">
                    <input
                      id="saanbi-access-password"
                      data-testid="admin-password-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={configured ? 'current-password' : 'new-password'}
                      placeholder="Masukkan password..."
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3 pr-11 text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 focus:border-[#243BFF] focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#4F5565] dark:text-white/55 hover:text-[#05060A] dark:hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {!configured && (
                  <div>
                    <label
                      htmlFor="saanbi-confirm-password"
                      className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-2"
                    >
                      Ulangi Password
                    </label>
                    <input
                      id="saanbi-confirm-password"
                      data-testid="admin-password-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      placeholder="Ulangi password..."
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-3 text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 focus:border-[#243BFF] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  data-testid="admin-login-submit"
                  disabled={authSubmitting}
                  className="w-full rounded-full bg-[#243BFF] hover:bg-[#1A30E8] disabled:opacity-60 px-6 py-3.5 text-sm font-bold text-white transition-all cobalt-glow"
                >
                  {authSubmitting
                    ? 'Memverifikasi...'
                    : configured
                      ? 'Masuk ke Dashboard'
                      : 'Simpan & Buka Dashboard'}
                </button>
              </form>

              <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#4F5565] dark:text-white/50">
                <ShieldCheck className="h-3.5 w-3.5 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
                <span>Cukup password admin · Cookie aman berlaku 8 jam</span>
              </p>
            </div>
          </div>
        ) : (
          /* ======================== AUTHENTICATED DASHBOARD WITH LEFT SIDEBAR ======================== */
          <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start" data-testid="admin-dashboard-view">
            {/* Left Sidebar Navigation (Desktop) & Horizontal Scroll Nav (Mobile) */}
            <aside className="w-full lg:w-64 shrink-0 lg:sticky lg:top-24 space-y-4">
              <div className="luxury-card rounded-3xl p-3 lg:p-4">
                <p className="hidden lg:block px-3 pb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4F5565] dark:text-white/50">
                  Menu Kelola
                </p>

                <nav
                  aria-label="Navigasi kelola admin"
                  className="grid grid-cols-2 gap-1.5 lg:flex lg:flex-col"
                >
                  {(
                    [
                      {
                        id: 'table' as const,
                        label: 'Tabel Reservasi',
                        icon: Table2,
                        count: reservations.length,
                        testId: 'tab-table-view',
                      },
                      {
                        id: 'schedule' as const,
                        label: 'Jadwal Booking',
                        icon: CalendarDays,
                        count: groupedSchedule.length,
                        testId: 'tab-schedule-view',
                      },
                      {
                        id: 'availability' as const,
                        label: 'Ketersediaan',
                        icon: CalendarOff,
                        count: blockedDates.length,
                        testId: 'tab-availability-view',
                      },
                      {
                        id: 'services' as const,
                        label: 'Kelola Layanan',
                        icon: Scissors,
                        count: services.length,
                        testId: 'tab-services-view',
                      },
                    ] as const
                  ).map((item) => {
                    const active = activeTab === item.id;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={item.testId}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setActiveTab(item.id)}
                        className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 lg:px-3.5 text-left text-xs sm:text-[13px] font-semibold transition-all w-full ${
                          active
                            ? 'bg-[#1630E8] text-white cobalt-glow-subtle'
                            : 'text-[#4F5565] dark:text-white/75 hover:bg-black/5 dark:hover:bg-white/8 hover:text-[#05060A] dark:hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums px-2 py-0.5 rounded-full shrink-0 ${
                            active
                              ? 'bg-white/20 text-white'
                              : 'bg-black/6 dark:bg-white/10 text-[#4F5565] dark:text-white/60'
                          }`}
                        >
                          {item.count}
                        </span>
                      </button>
                    );
                  })}
                </nav>

                <div className="hidden lg:block mt-4 pt-4 border-t border-black/8 dark:border-white/10 px-3 space-y-1 text-[11px] text-[#4F5565] dark:text-white/50">
                  <p className="inline-flex items-center gap-1.5 font-semibold text-[#05060A] dark:text-white/85">
                    <Database className="h-3.5 w-3.5 text-[#1630E8] dark:text-[#8EA0FF]" aria-hidden="true" />
                    PostgreSQL Server
                  </p>
                  {expiresAt ? <p>Sesi aktif hingga {formatExpiry(expiresAt)}</p> : null}
                  {lastSyncedAt ? <p>Diperbarui {formatExpiry(lastSyncedAt)}</p> : null}
                  {authSource === 'runtime_claimed' ? <p>Mode pratinjau</p> : null}
                </div>
              </div>
            </aside>

            {/* Right Main Content Column */}
            <div className="flex-1 min-w-0 w-full space-y-6">
              {/* Heading & Sync Controls */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1630E8] dark:text-[#8EA0FF]">
                    Dashboard Admin · @saannbi
                  </p>
                  <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#05060A] dark:text-white">
                    {activeTab === 'table'
                      ? 'Kelola Reservasi Pelanggan'
                      : activeTab === 'schedule'
                        ? 'Jadwal Booking Pelanggan'
                        : activeTab === 'availability'
                          ? 'Kelola Ketersediaan Kapster'
                          : 'Kelola Layanan & Harga'}
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-[#4F5565] dark:text-white/60">
                    {activeTab === 'table'
                      ? 'Pantau dan konfirmasi semua reservasi pelanggan yang masuk.'
                      : activeTab === 'schedule'
                        ? 'Lihat ringkasan reservasi pelanggan yang dikelompokkan per tanggal dan jam.'
                        : activeTab === 'availability'
                          ? 'Blokir atau buka slot jam, tutup tanggal libur, atau tambahkan jam ekstra untuk kapster.'
                          : 'Tambah, ubah, atau hapus layanan yang tampil pada halaman publik pelanggan.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={loadingRows}
                  onClick={() => void loadDashboardData(false)}
                  className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full border border-black/14 dark:border-white/15 bg-white dark:bg-[#0B0C10] px-4 py-2 text-xs font-semibold text-[#05060A] dark:text-white hover:border-[#1630E8] dark:hover:border-white disabled:opacity-60 transition-colors shrink-0"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingRows ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Muat Ulang</span>
                </button>
              </div>

              {dbUnconfigured ? (
                /* ======================== POSTGRESQL CONNECTION NOTICE ======================== */
                <div
                  data-testid="postgres-unconfigured-card"
                  className="luxury-card rounded-3xl p-6 sm:p-8 max-w-2xl"
                >
                  <div className="flex items-start gap-4">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1630E8]/12 text-[#1630E8] dark:bg-[#1630E8]/20 dark:text-[#8EA0FF]">
                      <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="flex-1">
                      <h2 className="font-display text-lg sm:text-xl font-bold text-[#05060A] dark:text-white">
                        Database PostgreSQL Belum Terhubung
                      </h2>
                      <p className="mt-1.5 text-xs sm:text-sm text-[#4F5565] dark:text-white/65 leading-relaxed">
                        Tambahkan variabel lingkungan{' '}
                        <code className="font-mono font-semibold text-[#05060A] dark:text-white">
                          POSTGRES_URL
                        </code>{' '}
                        atau{' '}
                        <code className="font-mono font-semibold text-[#05060A] dark:text-white">
                          DATABASE_URL
                        </code>{' '}
                        (dari Neon atau Supabase di menu Storage Vercel), lalu redeploy. Tabel reservasi, jadwal, dan layanan akan dibuat otomatis pada koneksi pertama.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Summary KPI Cards (shown on reservation views) */}
                  {(activeTab === 'table' || activeTab === 'schedule') && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="luxury-card rounded-2xl p-5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#4F5565] dark:text-white/60">
                            Total Reservasi
                          </span>
                          <CalendarClock
                            className="h-4 w-4 text-[#1630E8] dark:text-[#8EA0FF]"
                            aria-hidden="true"
                          />
                        </div>
                        <p
                          data-testid="kpi-total"
                          className="mt-2 font-display text-3xl font-extrabold text-[#05060A] dark:text-white tabular-nums"
                        >
                          {metrics.total}
                        </p>
                        <p className="mt-1 text-[11px] text-[#4F5565] dark:text-white/50">
                          {metrics.cancelled} dibatalkan
                        </p>
                      </div>

                      <div className="luxury-card rounded-2xl p-5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#4F5565] dark:text-white/60">
                            Menunggu Konfirmasi
                          </span>
                          <Clock3 className="h-4 w-4 text-amber-500" aria-hidden="true" />
                        </div>
                        <p
                          data-testid="kpi-pending"
                          className="mt-2 font-display text-3xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums"
                        >
                          {metrics.pending}
                        </p>
                        <p className="mt-1 text-[11px] text-[#4F5565] dark:text-white/50">
                          Status Pending
                        </p>
                      </div>

                      <div className="luxury-card rounded-2xl p-5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#4F5565] dark:text-white/60">
                            Dikonfirmasi / Selesai
                          </span>
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                        </div>
                        <p
                          data-testid="kpi-confirmed"
                          className="mt-2 font-display text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums"
                        >
                          {metrics.confirmed}
                        </p>
                        <p className="mt-1 text-[11px] text-[#4F5565] dark:text-white/50">
                          Status Confirmed
                        </p>
                      </div>
                    </div>
                  )}

                  {dashboardError && (
                    <div
                      role="alert"
                      className="flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
                    >
                      <XCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{dashboardError}</span>
                    </div>
                  )}

                  {/* Search / Date / Status Filter Toolbar (reservation views only) */}
                  {(activeTab === 'table' || activeTab === 'schedule') && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-end">
                        <p className="font-mono text-xs text-[#4F5565] dark:text-white/55 tabular-nums">
                          Menampilkan {filteredReservations.length} dari {reservations.length} reservasi
                        </p>
                      </div>

                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
                      <div className="relative flex-1 max-w-md">
                        <Search
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4F5565] dark:text-white/45"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          data-testid="admin-search-input"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama, WhatsApp, layanan, catatan..."
                          className="w-full rounded-full border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] pl-10 pr-4 py-2.5 text-xs sm:text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 focus:border-[#243BFF] focus:outline-none"
                        />
                      </div>

                      {/* Date Filter */}
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          aria-label="Filter tanggal reservasi"
                          data-testid="admin-date-filter"
                          value={dateFilter}
                          onChange={(e) => setDateFilter(e.target.value)}
                          className="rounded-full border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2 font-mono text-xs text-[#05060A] dark:text-white focus:border-[#243BFF] focus:outline-none dark:[color-scheme:dark]"
                        />
                        <button
                          type="button"
                          onClick={() => setDateFilter(dateFilter === todayIso ? '' : todayIso)}
                          className={`rounded-full px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            dateFilter === todayIso
                              ? 'bg-[#05060A] text-white dark:bg-white dark:text-[#05060A]'
                              : 'border border-black/12 dark:border-white/15 text-[#4F5565] dark:text-white/75 hover:border-black/30 dark:hover:border-white/35'
                          }`}
                        >
                          Hari Ini
                        </button>
                        {dateFilter && (
                          <button
                            type="button"
                            aria-label="Hapus filter tanggal"
                            onClick={() => setDateFilter('')}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/12 dark:border-white/15 text-[#4F5565] dark:text-white/70 hover:text-[#05060A] dark:hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-2"
                      role="group"
                      aria-label="Filter status"
                    >
                      {(['ALL', 'Pending', 'Confirmed', 'Cancelled'] as const).map((tab) => {
                        const active = statusFilter === tab;
                        const label = tab === 'ALL' ? 'Semua' : tab;
                        return (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setStatusFilter(tab)}
                            className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#243BFF] text-white'
                                : 'border border-black/12 dark:border-white/15 bg-white dark:bg-[#0B0C10] text-[#4F5565] dark:text-white/75 hover:border-black/30 dark:hover:border-white/35'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                    </div>
                    </div>
                  )}

                  {/* ======================== TAB 1: TABEL RESERVASI ======================== */}
                  {activeTab === 'table' ? (
                  <div className="luxury-card rounded-3xl overflow-hidden">
                    {loadingRows && reservations.length === 0 ? (
                      <div className="py-16 text-center text-sm text-[#4F5565] dark:text-white/60">
                        Memuat data reservasi dari PostgreSQL...
                      </div>
                    ) : filteredReservations.length === 0 ? (
                      <div className="py-16 px-4 text-center">
                        <p className="font-display text-base font-bold text-[#05060A] dark:text-white">
                          Belum ada data reservasi yang sesuai
                        </p>
                        <p className="mt-1 text-xs sm:text-sm text-[#4F5565] dark:text-white/55">
                          Coba ubah filter status, tanggal, atau kata kunci pencarian.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#0B0C10] text-[11px] uppercase tracking-wider text-[#4F5565] dark:text-white/55">
                              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                                Waktu Input
                              </th>
                              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Nama</th>
                              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                                WhatsApp
                              </th>
                              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                                Tanggal
                              </th>
                              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Jam</th>
                              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                                Layanan
                              </th>
                              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                                Catatan
                              </th>
                              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                                Status
                              </th>
                              <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">
                                Aksi
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/8 dark:divide-white/8">
                            {filteredReservations.map((row) => {
                              const badge = STATUS_BADGE_MAP[row.status];
                              const busy = updatingRowId === row.id;

                              return (
                                <tr
                                  key={row.id}
                                  data-testid={`reservation-row-${row.id}`}
                                  className="hover:bg-black/[0.02] dark:hover:bg-white/[0.025] transition-colors align-top"
                                >
                                  <td className="py-4 px-4 whitespace-nowrap font-mono text-[11px] text-[#4F5565] dark:text-white/60 tabular-nums">
                                    {formatReservationTimestamp(row.createdAtIso)}
                                  </td>

                                  <td className="py-4 px-4 min-w-[140px]">
                                    <p className="font-semibold text-[#05060A] dark:text-white">
                                      {row.nama}
                                    </p>
                                    {row.bookingCode && (
                                      <p className="mt-0.5 font-mono text-[10px] text-[#4F5565] dark:text-white/45">
                                        {row.bookingCode}
                                      </p>
                                    )}
                                  </td>

                                  <td className="py-4 px-4 font-mono tabular-nums whitespace-nowrap">
                                    <a
                                      href={toWaChatUrl(row.whatsapp)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 text-[#243BFF] dark:text-[#8EA0FF] hover:underline font-medium"
                                    >
                                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                      {row.whatsapp}
                                    </a>
                                  </td>

                                  <td className="py-4 px-4 whitespace-nowrap font-mono tabular-nums font-semibold text-[#05060A] dark:text-white">
                                    {row.tanggalReservasi}
                                  </td>

                                  <td className="py-4 px-4 whitespace-nowrap font-mono tabular-nums font-semibold text-[#243BFF] dark:text-[#8EA0FF]">
                                    {row.jamReservasi} WITA
                                  </td>

                                  <td className="py-4 px-4 text-[#252832] dark:text-white/85 font-medium min-w-[140px]">
                                    {row.layanan}
                                  </td>

                                  <td className="py-4 px-4 min-w-[180px] max-w-[260px] text-xs text-[#4F5565] dark:text-white/65">
                                    {row.catatan || '-'}
                                  </td>

                                  <td className="py-4 px-4 whitespace-nowrap">
                                    <span
                                      data-testid={`status-badge-${row.id}`}
                                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${badge.classes}`}
                                    >
                                      <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                                      {badge.label}
                                    </span>
                                  </td>

                                  <td className="py-4 px-4 whitespace-nowrap text-right">
                                    <div className="inline-flex items-center gap-1.5">
                                      {(
                                        ['Pending', 'Confirmed', 'Cancelled'] as const
                                      ).map((statusOption) => {
                                        const isCurrent = row.status === statusOption;
                                        return (
                                          <button
                                            key={statusOption}
                                            type="button"
                                            disabled={busy || isCurrent}
                                            onClick={() =>
                                              void handleUpdateStatus(row, statusOption)
                                            }
                                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                              isCurrent
                                                ? 'bg-[#05060A] text-white dark:bg-white dark:text-[#05060A] cursor-default'
                                                : 'border border-black/12 dark:border-white/15 bg-white dark:bg-[#101217] text-[#4F5565] dark:text-white/75 hover:border-[#243BFF] hover:text-[#243BFF] dark:hover:border-white dark:hover:text-white disabled:opacity-50'
                                            }`}
                                          >
                                            {statusOption}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : activeTab === 'schedule' ? (
                  /* ======================== TAB 2: JADWAL BOOKING ======================== */
                  <div className="space-y-5" data-testid="schedule-view">
                    {loadingRows && reservations.length === 0 ? (
                      <div className="luxury-card rounded-3xl py-16 text-center text-sm text-[#4F5565] dark:text-white/60">
                        Memuat jadwal booking dari PostgreSQL...
                      </div>
                    ) : groupedSchedule.length === 0 ? (
                      <div className="luxury-card rounded-3xl py-16 px-4 text-center">
                        <p className="font-display text-base font-bold text-[#05060A] dark:text-white">
                          Belum ada jadwal booking pada filter ini
                        </p>
                        <p className="mt-1 text-xs sm:text-sm text-[#4F5565] dark:text-white/55">
                          Coba ubah tanggal, status, atau kata kunci pencarian.
                        </p>
                      </div>
                    ) : (
                      groupedSchedule.map((group) => (
                        <section
                          key={group.date}
                          data-testid={`schedule-date-group-${group.date}`}
                          className="luxury-card rounded-3xl overflow-hidden"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#0B0C10] px-5 py-4">
                            <div>
                              <p className="font-display text-base sm:text-lg font-extrabold text-[#05060A] dark:text-white">
                                {formatIndonesianDate(group.date)}
                              </p>
                              <p className="font-mono text-xs text-[#4F5565] dark:text-white/55">
                                {group.date}
                                {group.date === todayIso ? ' · Hari Ini' : ''}
                              </p>
                            </div>
                            <span className="rounded-full border border-[#243BFF]/30 bg-[#243BFF]/10 px-3 py-1 font-mono text-xs font-semibold text-[#243BFF] dark:text-[#8EA0FF] tabular-nums">
                              {group.activeCount} slot terisi · {group.totalCount} total
                            </span>
                          </div>

                          <div className="divide-y divide-black/8 dark:divide-white/8">
                            {group.slots.map((slot) => (
                              <div
                                key={`${group.date}_${slot.time}`}
                                className="p-4 sm:p-5 flex flex-col md:flex-row md:items-start gap-4"
                              >
                                <div className="md:w-36 shrink-0">
                                  <span
                                    className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 font-mono text-sm font-bold tabular-nums ${
                                      slot.hasActiveBooking
                                        ? 'bg-[#243BFF] text-white'
                                        : 'border border-black/12 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] text-[#4F5565] dark:text-white/60'
                                    }`}
                                  >
                                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                                    {slot.time} WITA
                                  </span>
                                  <p className="mt-1.5 text-[11px] font-semibold text-[#4F5565] dark:text-white/55">
                                    {slot.hasActiveBooking ? 'Slot Terisi' : 'Dibatalkan'}
                                  </p>
                                </div>

                                <div className="flex-1 space-y-3">
                                  {slot.items.map((row) => {
                                    const badge = STATUS_BADGE_MAP[row.status];
                                    const busy = updatingRowId === row.id;

                                    return (
                                      <div
                                        key={row.id}
                                        className="rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0B0C10] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                                      >
                                        <div className="space-y-1">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <p className="font-semibold text-sm sm:text-base text-[#05060A] dark:text-white">
                                              {row.nama}
                                            </p>
                                            <span
                                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                                            >
                                              <span
                                                className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                                              />
                                              {badge.label}
                                            </span>
                                          </div>

                                          <p className="text-xs sm:text-sm font-medium text-[#243BFF] dark:text-[#8EA0FF]">
                                            {row.layanan}
                                          </p>

                                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4F5565] dark:text-white/60">
                                            <a
                                              href={toWaChatUrl(row.whatsapp)}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 font-mono text-[#05060A] dark:text-white/85 hover:text-[#243BFF] dark:hover:text-[#8EA0FF] hover:underline"
                                            >
                                              <MessageCircle
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                              />
                                              {row.whatsapp}
                                            </a>
                                            <span className="font-mono text-[11px]">
                                              Input: {formatReservationTimestamp(row.createdAtIso)}
                                            </span>
                                          </div>

                                          {row.catatan && (
                                            <p className="pt-1 text-xs text-[#4F5565] dark:text-white/65">
                                              Catatan: {row.catatan}
                                            </p>
                                          )}
                                        </div>

                                        <div className="inline-flex items-center gap-1.5 shrink-0 self-start lg:self-center">
                                          {(
                                            ['Pending', 'Confirmed', 'Cancelled'] as const
                                          ).map((statusOption) => {
                                            const isCurrent = row.status === statusOption;
                                            return (
                                              <button
                                                key={statusOption}
                                                type="button"
                                                disabled={busy || isCurrent}
                                                onClick={() =>
                                                  void handleUpdateStatus(row, statusOption)
                                                }
                                                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                                  isCurrent
                                                    ? 'bg-[#05060A] text-white dark:bg-white dark:text-[#05060A] cursor-default'
                                                    : 'border border-black/12 dark:border-white/15 bg-white dark:bg-[#101217] text-[#4F5565] dark:text-white/75 hover:border-[#243BFF] hover:text-[#243BFF] dark:hover:border-white dark:hover:text-white disabled:opacity-50'
                                                }`}
                                              >
                                                {statusOption}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      ))
                    )}
                  </div>
                ) : activeTab === 'availability' ? (
                  /* ======================== TAB 3: KELOLA KETERSEDIAAN KAPSTER ======================== */
                  <AdminAvailabilityPanel
                    publicSlots={publicSlots}
                    blockedDates={blockedDates}
                    customSlots={customSlots}
                    reservations={reservations}
                    mutating={mutatingSchedule}
                    onMutateSchedule={handleMutateSchedule}
                    onUpdateReservationStatus={handleUpdateStatus}
                    updatingRowId={updatingRowId}
                  />
                ) : (
                  /* ======================== TAB 4: KELOLA LAYANAN ======================== */
                  <AdminServicesPanel
                    services={services}
                    mutating={mutatingServices}
                    onCreateService={handleCreateService}
                    onUpdateService={handleUpdateService}
                    onDeleteService={handleDeleteService}
                  />
                )}
              </>
            )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
