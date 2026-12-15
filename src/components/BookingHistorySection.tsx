import React from 'react';
import { Calendar, Clock, History, MessageCircle, Trash2 } from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatIndonesianDate,
  formatRupiah,
  type CustomerBookingHistoryItem,
} from '../utils/bookingLogic';

interface BookingHistorySectionProps {
  history: CustomerBookingHistoryItem[];
  onRemoveItem: (bookingCode: string) => void;
  onBookAgain: () => void;
}

export const BookingHistorySection: React.FC<BookingHistorySectionProps> = ({
  history,
  onRemoveItem,
  onBookAgain,
}) => {
  return (
    <section
      id="riwayat"
      className="scroll-mt-16 border-b border-black/10 dark:border-white/10 bg-[#F6F7F9] dark:bg-black py-14 lg:py-16 transition-colors"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1630E8] dark:text-[#8EA0FF]">
              Riwayat Perangkat Anda
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#05060A] dark:text-white">
              Booking History Pelanggan
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#4F5565] dark:text-slate-400">
            Tersimpan privat di perangkat Anda untuk akses cepat kode booking & konfirmasi ulang.
          </p>
        </div>

        {history.length === 0 ? (
          <div className="mt-6 luxury-card rounded-2xl p-8 text-center">
            <History
              className="mx-auto h-7 w-7 text-[#1630E8] dark:text-[#8EA0FF]"
              aria-hidden="true"
            />
            <p className="mt-3 font-display text-base font-bold text-[#05060A] dark:text-white">
              Belum Ada Riwayat Reservasi di Perangkat Ini
            </p>
            <p className="mt-1 text-xs sm:text-sm text-[#4F5565] dark:text-slate-400 max-w-md mx-auto">
              Setelah Anda menyelesaikan reservasi cukur, kode booking dan detail jadwal akan muncul otomatis di sini.
            </p>
            <button
              type="button"
              onClick={onBookAgain}
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#1630E8] to-[#3B50F6] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity cobalt-glow-subtle"
            >
              Buat Reservasi Pertama
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {history.map((item) => {
              const waLink = buildWhatsAppUrl({
                fullName: item.fullName,
                whatsapp: item.whatsapp,
                serviceName: item.serviceName,
                date: item.date,
                time: item.time,
                notes: item.notes,
                bookingCode: item.bookingCode,
              });

              return (
                <article
                  key={item.bookingCode}
                  className="luxury-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#1630E8]/50 dark:hover:border-[#6E85FF]/50 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold text-[#1630E8] dark:text-[#8EA0FF] tabular-nums">
                          {item.bookingCode}
                        </p>
                        <h3 className="mt-1 font-display text-base font-bold text-[#05060A] dark:text-white">
                          {item.serviceName}
                        </h3>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#05060A] dark:text-slate-200 tabular-nums">
                        {formatRupiah(item.price)}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs text-[#4F5565] dark:text-slate-400">
                      <p className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 text-[#1630E8] dark:text-[#8EA0FF]" aria-hidden="true" />
                        <span>{formatIndonesianDate(item.date)}</span>
                      </p>
                      <p className="flex items-center gap-2 font-mono tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-[#1630E8] dark:text-[#8EA0FF]" aria-hidden="true" />
                        <span>{item.time} WITA · {item.fullName}</span>
                      </p>
                      {item.notes && (
                        <p className="pt-1 text-[#4F5565] dark:text-slate-400 line-clamp-2">
                          Catatan: {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2">
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1630E8] dark:text-[#8EA0FF] hover:underline"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Konfirmasi WhatsApp
                    </a>

                    <button
                      type="button"
                      aria-label={`Hapus riwayat ${item.bookingCode}`}
                      onClick={() => onRemoveItem(item.bookingCode)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
