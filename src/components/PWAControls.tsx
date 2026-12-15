import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'subtle' | 'footer' }> = ({
  variant = 'subtle',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'footer'
            ? 'inline-flex items-center gap-2 rounded-full border border-black/15 bg-black/5 px-4 py-2 text-xs font-semibold text-[#05060A] hover:bg-black/10 dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20 transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-2 rounded-full border border-black/15 bg-black/5 px-5 py-3 text-sm font-semibold text-[#05060A] hover:bg-black/10 dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-4 w-4 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
        Install Aplikasi
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-black/5 px-4 py-2 text-xs font-semibold text-[#05060A] hover:bg-black/10 dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
          Install di iOS
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-sm luxury-card rounded-2xl p-6 text-[#05060A] dark:text-white">
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="ios-install-title"
                  className="font-display text-lg font-bold"
                >
                  Install di iPhone / iPad
                </h3>
                <button
                  type="button"
                  aria-label="Tutup panduan install iOS"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-[#4F5565] hover:text-[#05060A] dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-[#4F5565] dark:text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Ketuk tombol <strong className="text-[#05060A] dark:text-white">Share</strong> pada bilah Safari.</li>
                <li>Gulir ke bawah lalu pilih <strong className="text-[#05060A] dark:text-white">Add to Home Screen</strong>.</li>
                <li>Ketuk <strong className="text-[#05060A] dark:text-white">Add</strong> untuk akses reservasi cepat.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full rounded-full bg-[#1630E8] hover:bg-[#1127C7] py-2.5 text-sm font-semibold text-white transition-colors"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-white dark:bg-[#101217] px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200 shadow-lg"
    >
      <WifiOff className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
      <span>Mode Offline — Menampilkan data tersimpan sementara.</span>
    </div>
  );
};
