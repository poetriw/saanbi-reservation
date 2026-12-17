import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  XCircle,
} from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import { SaanbiLogo } from './SaanbiLogo';

export type AdminReservationStatus = 'Pending' | 'Confirmed' | 'Cancelled';

export interface AdminReservationRow {
  id: string;
  rowNumber: number | null;
  timestamp: string;
  fullName: string;
  whatsapp: string;
  date: string;
  time: string;
  serviceName: string;
  notes: string;
  status: AdminReservationStatus;
}

interface AdminCheckResponse {
  ok: boolean;
  authenticated: boolean;
  configured: boolean;
  authSource: 'env' | 'runtime_claimed' | 'unconfigured';
  secretKeyConfigured: boolean;
  expiresAt: number | null;
}

interface AdminReservationsResponse {
  ok: boolean;
  sheetsConfigured: boolean;
  source: 'google_sheets' | 'sheets_upgrade_needed' | 'server_session_store';
  reservations: AdminReservationRow[];
  warning?: string;
  error?: string;
}

interface HiddenAdminPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToPublic: () => void;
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
  AdminReservationStatus,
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

  // Dashboard data state
  const [loadingRows, setLoadingRows] = useState(false);
  const [reservations, setReservations] = useState<AdminReservationRow[]>([]);
  const [sheetsConfigured, setSheetsConfigured] = useState(false);
  const [dataSource, setDataSource] = useState<
    'google_sheets' | 'sheets_upgrade_needed' | 'server_session_store'
  >('server_session_store');
  const [dataWarning, setDataWarning] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Filters & row mutations
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AdminReservationStatus>('ALL');
  const [updatingRowId, setUpdatingRowId] = useState<string | null>(null);

  // Ensure <meta name="robots" content="noindex, nofollow"> is enforced on the admin route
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

  const loadReservations = useCallback(async () => {
    setLoadingRows(true);
    setDashboardError(null);
    try {
      const res = await fetch('/api/admin-reservations', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });

      if (res.status === 401) {
        setAuthenticated(false);
        setReservations([]);
        return;
      }

      const data = (await res.json()) as AdminReservationsResponse;
      if (!res.ok || !data.ok) {
        setDashboardError(data.error || 'Gagal memuat daftar reservasi.');
        return;
      }

      setReservations(Array.isArray(data.reservations) ? data.reservations : []);
      setSheetsConfigured(Boolean(data.sheetsConfigured));
      setDataSource(data.source);
      setDataWarning(data.warning || null);
    } catch {
      setDashboardError('Tidak dapat terhubung ke server reservasi.');
    } finally {
      setLoadingRows(false);
    }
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

  useEffect(() => {
    if (authenticated) {
      void loadReservations();
    }
  }, [authenticated, loadReservations]);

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
      setExpiresAt(null);
      setPasswordInput('');
    }
  };

  const handleUpdateStatus = async (
    row: AdminReservationRow,
    nextStatus: AdminReservationStatus
  ) => {
    if (row.status === nextStatus) return;
    setUpdatingRowId(row.id);
    setDashboardError(null);

    try {
      const res = await fetch('/api/admin-reservations', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: row.id,
          rowNumber: row.rowNumber,
          status: nextStatus,
        }),
      });

      if (res.status === 401) {
        setAuthenticated(false);
        setReservations([]);
        return;
      }

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setDashboardError(data.error || 'Gagal mengubah status reservasi.');
        return;
      }

      setReservations((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, status: nextStatus } : item))
      );
    } catch {
      setDashboardError('Gagal menghubungi server saat memperbarui status.');
    } finally {
      setUpdatingRowId(null);
    }
  };

  // Summary metrics
  const metrics = useMemo(() => {
    const total = reservations.length;
    const pending = reservations.filter((r) => r.status === 'Pending').length;
    const confirmed = reservations.filter((r) => r.status === 'Confirmed').length;
    const cancelled = reservations.filter((r) => r.status === 'Cancelled').length;
    return { total, pending, confirmed, cancelled };
  }, [reservations]);

  const filteredReservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reservations.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.fullName.toLowerCase().includes(q) ||
        row.whatsapp.toLowerCase().includes(q) ||
        row.serviceName.toLowerCase().includes(q) ||
        row.date.toLowerCase().includes(q) ||
        row.time.toLowerCase().includes(q) ||
        row.notes.toLowerCase().includes(q)
      );
    });
  }, [reservations, searchQuery, statusFilter]);

  return (
    <div className="min-h-screen bg-white text-[#05060A] dark:bg-black dark:text-white flex flex-col transition-colors duration-300">
      {/* Minimal Top Bar without public nav noise */}
      <header className="sticky top-0 z-30 h-16 border-b border-black/10 dark:border-white/10 bg-white/90 dark:bg-black/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center text-[#05060A] dark:text-white">
              <SaanbiLogo className="h-8 w-8" />
            </span>
            <div className="leading-tight">
              <p className="font-display text-sm sm:text-base font-extrabold tracking-tight">
                SAANBI PANEL
              </p>
              <p className="font-mono text-[11px] text-[#4F5565] dark:text-white/55">
                Manajemen Reservasi Privat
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

      <main className="flex-1 mx-auto w-full max-w-[1200px] px-4 sm:px-6 py-10 sm:py-14">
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
                <span>Sesi terlindungi cookie terenkripsi · Berlaku 8 jam</span>
              </p>
            </div>
          </div>
        ) : (
          /* ======================== AUTHENTICATED DASHBOARD ======================== */
          <div className="space-y-8" data-testid="admin-dashboard-view">
            {/* Heading & Meta */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#243BFF] dark:text-[#8EA0FF]">
                  Dashboard Reservasi · @saannbi
                </p>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#05060A] dark:text-white">
                  Daftar Reservasi Pelanggan
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-[#4F5565] dark:text-white/60">
                  Sumber data:{' '}
                  <span className="font-semibold text-[#05060A] dark:text-white">
                    {dataSource === 'google_sheets'
                      ? 'Google Sheets (Sinkron Langsung)'
                      : 'Sesi Server Lokal'}
                  </span>
                  {expiresAt ? ` · Sesi aktif hingga ${formatExpiry(expiresAt)}` : ''}
                  {authSource === 'runtime_claimed' ? ' · Mode pratinjau' : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadReservations()}
                disabled={loadingRows}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-4 py-2.5 text-xs font-semibold text-[#05060A] dark:text-white hover:border-[#243BFF] dark:hover:border-white transition-colors self-start sm:self-auto"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingRows ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Muat Ulang Data
              </button>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="luxury-card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#4F5565] dark:text-white/60">
                    Total Reservasi
                  </span>
                  <CalendarClock className="h-4 w-4 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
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

            {/* Sheets Guidance / Warning Banner */}
            {(!sheetsConfigured || dataWarning) && (
              <div className="flex items-start gap-3 rounded-2xl border border-[#243BFF]/25 bg-[#243BFF]/6 dark:bg-[#243BFF]/14 px-4 py-3.5 text-xs sm:text-sm text-[#252832] dark:text-white/85">
                <FileSpreadsheet
                  className="h-4 w-4 text-[#243BFF] dark:text-[#8EA0FF] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p>
                  {dataWarning
                    ? dataWarning
                    : 'Variabel GOOGLE_SHEETS_WEBHOOK_URL belum dikonfigurasi. Saat ini tabel menampilkan reservasi dari sesi server aktif.'}
                </p>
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

            {/* Search & Status Filter Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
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
                  placeholder="Cari nama, nomor WA, layanan, tanggal..."
                  className="w-full rounded-full border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] pl-10 pr-4 py-2.5 text-xs sm:text-sm text-[#05060A] dark:text-white placeholder:text-slate-400 focus:border-[#243BFF] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter status">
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

            {/* Reservations Table */}
            <div className="luxury-card rounded-3xl overflow-hidden">
              {loadingRows && reservations.length === 0 ? (
                <div className="py-16 text-center text-sm text-[#4F5565] dark:text-white/60">
                  Memuat daftar reservasi...
                </div>
              ) : filteredReservations.length === 0 ? (
                <div className="py-16 px-4 text-center">
                  <p className="font-display text-base font-bold text-[#05060A] dark:text-white">
                    Belum ada data reservasi yang sesuai
                  </p>
                  <p className="mt-1 text-xs sm:text-sm text-[#4F5565] dark:text-white/55">
                    Coba ubah filter status atau kata kunci pencarian, atau buat reservasi baru dari halaman utama.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#0B0C10] text-[11px] uppercase tracking-wider text-[#4F5565] dark:text-white/55">
                        <th className="py-3.5 px-4 font-semibold">Pelanggan</th>
                        <th className="py-3.5 px-4 font-semibold">Kontak WA</th>
                        <th className="py-3.5 px-4 font-semibold">Tanggal &amp; Jam</th>
                        <th className="py-3.5 px-4 font-semibold">Layanan</th>
                        <th className="py-3.5 px-4 font-semibold">Status</th>
                        <th className="py-3.5 px-4 font-semibold text-right">Ubah Status</th>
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
                            <td className="py-4 px-4">
                              <p className="font-semibold text-[#05060A] dark:text-white">
                                {row.fullName}
                              </p>
                              {row.notes && (
                                <p className="mt-1 max-w-[240px] text-[11px] text-[#4F5565] dark:text-white/55 line-clamp-2">
                                  {row.notes}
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

                            <td className="py-4 px-4 whitespace-nowrap font-mono tabular-nums">
                              <p className="font-semibold text-[#05060A] dark:text-white">
                                {row.date}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#4F5565] dark:text-white/60">
                                {row.time}
                              </p>
                            </td>

                            <td className="py-4 px-4 text-[#252832] dark:text-white/85 font-medium">
                              {row.serviceName}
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
                                {(['Pending', 'Confirmed', 'Cancelled'] as const).map((statusOption) => {
                                  const isCurrent = row.status === statusOption;
                                  return (
                                    <button
                                      key={statusOption}
                                      type="button"
                                      disabled={busy || isCurrent}
                                      onClick={() => void handleUpdateStatus(row, statusOption)}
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
          </div>
        )}
      </main>
    </div>
  );
};
