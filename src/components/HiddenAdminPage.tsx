import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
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
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Table2,
  X,
  XCircle,
} from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../lib/firebase';
import {
  checkIsUserAdmin,
  subscribeFirestoreReservations,
  updateFirestoreReservationStatus,
  type FirestoreReservationRecord,
  type ReservationStatus,
} from '../lib/firestoreService';
import {
  filterReservations,
  formatReservationTimestamp,
  groupReservationsByDateAndTime,
} from '../utils/adminSchedule';
import { formatIndonesianDate, formatLocalDateISO } from '../utils/bookingLogic';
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

type DashboardTab = 'table' | 'schedule';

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

  // Hidden server password-gate states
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

  // Firebase Google Admin auth states (protects Firestore PII rules)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [checkingFirebaseAuth, setCheckingFirebaseAuth] = useState(true);
  const [firebaseAdminReady, setFirebaseAdminReady] = useState(false);
  const [firebaseAuthBusy, setFirebaseAuthBusy] = useState(false);
  const [firebaseAuthError, setFirebaseAuthError] = useState<string | null>(null);

  // Live Firestore reservations state
  const [loadingRows, setLoadingRows] = useState(false);
  const [reservations, setReservations] = useState<FirestoreReservationRecord[]>([]);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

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

  // Monitor Firebase Auth status once server gate is unlocked
  useEffect(() => {
    if (!authenticated) {
      setFirebaseAdminReady(false);
      setCheckingFirebaseAuth(false);
      return;
    }

    setCheckingFirebaseAuth(true);
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setFirebaseAuthError(null);

      if (!user) {
        setFirebaseAdminReady(false);
        setCheckingFirebaseAuth(false);
        return;
      }

      const isAdmin = await checkIsUserAdmin(user.uid, user.email, user.emailVerified);
      setFirebaseAdminReady(isAdmin);
      setCheckingFirebaseAuth(false);
    });

    return () => unsub();
  }, [authenticated]);

  // Subscribe live to Firestore `reservations` collection only when verified admin is active
  useEffect(() => {
    if (!authenticated || !firebaseAdminReady) {
      setReservations([]);
      setLoadingRows(false);
      return;
    }

    setLoadingRows(true);
    setDashboardError(null);

    const unsub = subscribeFirestoreReservations(
      (rows) => {
        setReservations(rows);
        setLoadingRows(false);
      },
      (err) => {
        setLoadingRows(false);
        setDashboardError(
          err.message.includes('permission')
            ? 'Akses Firestore ditolak. Pastikan Anda masuk dengan akun Google Admin terdaftar.'
            : 'Gagal memuat data reservasi dari Firestore.'
        );
      }
    );

    return () => unsub();
  }, [authenticated, firebaseAdminReady]);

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
      setDashboardError(null);
    }
  };

  const handleConnectGoogleAdmin = async () => {
    setFirebaseAuthBusy(true);
    setFirebaseAuthError(null);
    try {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, googleProvider);
      const isAdmin = await checkIsUserAdmin(
        cred.user.uid,
        cred.user.email,
        cred.user.emailVerified
      );
      setFirebaseAdminReady(isAdmin);
      if (!isAdmin) {
        setFirebaseAuthError(
          `Akun ${cred.user.email ?? 'ini'} belum terdaftar sebagai admin SAANBI (${BOOTSTRAPPED_ADMIN_EMAIL}).`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        setFirebaseAuthError('Jendela login Google ditutup sebelum selesai.');
      } else {
        setFirebaseAuthError('Gagal menghubungkan akun Google Admin. Coba lagi.');
      }
    } finally {
      setFirebaseAuthBusy(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setFirebaseAuthBusy(true);
    try {
      await signOut(auth);
      setFirebaseAdminReady(false);
      setReservations([]);
      setFirebaseAuthError(null);
    } finally {
      setFirebaseAuthBusy(false);
    }
  };

  const handleUpdateStatus = async (
    row: FirestoreReservationRecord,
    nextStatus: ReservationStatus
  ) => {
    if (row.status === nextStatus) return;
    setUpdatingRowId(row.id);
    setDashboardError(null);

    try {
      await updateFirestoreReservationStatus(row, nextStatus);
    } catch {
      setDashboardError('Gagal memperbarui status reservasi di Firestore. Coba lagi.');
    } finally {
      setUpdatingRowId(null);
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
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center text-[#05060A] dark:text-white">
              <SaanbiLogo className="h-8 w-8" />
            </span>
            <div className="leading-tight">
              <p className="font-display text-sm sm:text-base font-extrabold tracking-tight">
                SAANBI PANEL
              </p>
              <p className="font-mono text-[11px] text-[#4F5565] dark:text-white/55">
                Manajemen Reservasi Firestore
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

      <main className="flex-1 mx-auto w-full max-w-[1280px] px-4 sm:px-6 py-8 sm:py-12">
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
          <div className="space-y-7" data-testid="admin-dashboard-view">
            {/* Heading & Live Sync Status */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#243BFF] dark:text-[#8EA0FF]">
                  Dashboard Reservasi · @saannbi
                </p>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#05060A] dark:text-white">
                  Kelola Reservasi Pelanggan
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[#4F5565] dark:text-white/60">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#05060A] dark:text-white">
                    <Database className="h-3.5 w-3.5 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
                    Firebase Firestore (Real-time)
                  </span>
                  {expiresAt ? <span>· Sesi aktif hingga {formatExpiry(expiresAt)}</span> : null}
                  {authSource === 'runtime_claimed' ? <span>· Mode pratinjau</span> : null}
                </p>
              </div>

              {firebaseUser && (
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  <span className="rounded-full border border-black/12 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2 font-mono text-[11px] text-[#252832] dark:text-white/80">
                    {firebaseUser.email}
                  </span>
                  <button
                    type="button"
                    disabled={firebaseAuthBusy}
                    onClick={() => void handleDisconnectGoogle()}
                    className="rounded-full border border-black/12 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#4F5565] dark:text-white/70 hover:border-[#243BFF] hover:text-[#243BFF] dark:hover:border-white dark:hover:text-white transition-colors"
                  >
                    Ganti Akun Google
                  </button>
                </div>
              )}
            </div>

            {checkingFirebaseAuth ? (
              <div className="luxury-card rounded-3xl p-10 text-center">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#243BFF] border-t-transparent" />
                <p className="mt-3 text-sm text-[#4F5565] dark:text-white/60">
                  Memeriksa koneksi akun admin Firestore...
                </p>
              </div>
            ) : !firebaseAdminReady ? (
              /* ======================== GOOGLE ADMIN FIRESTORE CONNECTION ======================== */
              <div
                data-testid="firebase-admin-connect-card"
                className="luxury-card rounded-3xl p-6 sm:p-8 max-w-2xl"
              >
                <div className="flex items-start gap-4">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#243BFF]/12 text-[#243BFF] dark:bg-[#243BFF]/20 dark:text-[#8EA0FF]">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="flex-1">
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#05060A] dark:text-white">
                      {firebaseUser
                        ? 'Akun Google Belum Terdaftar sebagai Admin'
                        : 'Hubungkan Akun Google Admin ke Firestore'}
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm text-[#4F5565] dark:text-white/65 leading-relaxed">
                      Data pribadi pelanggan pada koleksi{' '}
                      <code className="font-mono font-semibold text-[#05060A] dark:text-white">
                        reservations
                      </code>{' '}
                      dilindungi oleh Firestore Security Rules. Silakan masuk dengan akun Google admin (
                      <span className="font-mono font-semibold">{BOOTSTRAPPED_ADMIN_EMAIL}</span>) untuk melihat tabel reservasi dan mengubah status secara real-time.
                    </p>

                    {firebaseAuthError && (
                      <div
                        role="alert"
                        className="mt-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
                      >
                        {firebaseAuthError}
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        data-testid="connect-google-admin-btn"
                        disabled={firebaseAuthBusy}
                        onClick={() => void handleConnectGoogleAdmin()}
                        className="inline-flex items-center gap-2 rounded-full bg-[#243BFF] hover:bg-[#1A30E8] disabled:opacity-60 px-5 py-3 text-xs sm:text-sm font-bold text-white transition-all cobalt-glow"
                      >
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {firebaseAuthBusy
                            ? 'Menghubungkan...'
                            : firebaseUser
                              ? 'Pilih Akun Google Admin Lain'
                              : 'Hubungkan Google Admin'}
                        </span>
                      </button>

                      {firebaseUser && (
                        <button
                          type="button"
                          disabled={firebaseAuthBusy}
                          onClick={() => void handleDisconnectGoogle()}
                          className="rounded-full border border-black/14 dark:border-white/15 px-4 py-3 text-xs sm:text-sm font-semibold text-[#4F5565] dark:text-white/75 hover:border-[#05060A] dark:hover:border-white transition-colors"
                        >
                          Putuskan Akun
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Summary KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="luxury-card rounded-2xl p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#4F5565] dark:text-white/60">
                        Total Reservasi
                      </span>
                      <CalendarClock
                        className="h-4 w-4 text-[#243BFF] dark:text-[#8EA0FF]"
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

                {dashboardError && (
                  <div
                    role="alert"
                    className="flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
                  >
                    <XCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{dashboardError}</span>
                  </div>
                )}

                {/* View Tabs + Search / Date / Status Filter Toolbar */}
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div
                      role="tablist"
                      aria-label="Mode tampilan reservasi"
                      className="inline-flex rounded-full border border-black/12 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] p-1 self-start"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'table'}
                        data-testid="tab-table-view"
                        onClick={() => setActiveTab('table')}
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                          activeTab === 'table'
                            ? 'bg-[#243BFF] text-white'
                            : 'text-[#4F5565] dark:text-white/70 hover:text-[#05060A] dark:hover:text-white'
                        }`}
                      >
                        <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tabel Reservasi</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'schedule'}
                        data-testid="tab-schedule-view"
                        onClick={() => setActiveTab('schedule')}
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                          activeTab === 'schedule'
                            ? 'bg-[#243BFF] text-white'
                            : 'text-[#4F5565] dark:text-white/70 hover:text-[#05060A] dark:hover:text-white'
                        }`}
                      >
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Jadwal Booking</span>
                      </button>
                    </div>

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

                {/* ======================== TAB 1: TABEL RESERVASI ======================== */}
                {activeTab === 'table' ? (
                  <div className="luxury-card rounded-3xl overflow-hidden">
                    {loadingRows && reservations.length === 0 ? (
                      <div className="py-16 text-center text-sm text-[#4F5565] dark:text-white/60">
                        Memuat data reservasi dari Firestore...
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
                ) : (
                  /* ======================== TAB 2: JADWAL BOOKING ======================== */
                  <div className="space-y-5" data-testid="schedule-view">
                    {loadingRows && reservations.length === 0 ? (
                      <div className="luxury-card rounded-3xl py-16 text-center text-sm text-[#4F5565] dark:text-white/60">
                        Memuat jadwal booking dari Firestore...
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
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
