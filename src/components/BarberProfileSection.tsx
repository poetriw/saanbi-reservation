import React from 'react';
import { Award, Clock, Instagram, MapPin, Scissors, ArrowRight, CalendarCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { BARBER_PROFILE } from '../data/catalog';
import type { ThemeMode } from '../hooks/useTheme';

interface BarberProfileSectionProps {
  theme: ThemeMode;
  onBookNow: () => void;
}

export const BarberProfileSection: React.FC<BarberProfileSectionProps> = ({
  onBookNow,
}) => {
  return (
    <section
      id="kapster"
      className="scroll-mt-16 bg-white dark:bg-black py-16 lg:py-20 transition-colors duration-300 border-b border-black/10 dark:border-white/10"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Editorial Identity Column (Strictly Individual Barber Branding) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-5"
          >
            <p className="text-xs font-semibold tracking-wide text-[#243BFF] dark:text-[#8EA0FF]">
              Profil Master Kapster Individu · {BARBER_PROFILE.handle}
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#05060A] dark:text-white leading-[1.12]">
              Kenali {BARBER_PROFILE.fullName} ({BARBER_PROFILE.barberName})
            </h2>
            <p className="mt-4 text-sm sm:text-base text-[#4F5565] dark:text-white/70 leading-relaxed">
              Menggabungkan disiplin arsitektur fade, keseimbangan proporsi kepala, dan teknik gunting bertekstur untuk hasil potongan yang tetap rapi sejak hari pertama hingga minggu ketiga — melayani janji temu privat 1-on-1 maupun Delivery Haircut area Makassar.
            </p>

            {/* Key Track Record Metrics */}
            <div className="mt-7 grid grid-cols-3 gap-4 border-y border-black/10 dark:border-white/12 py-5">
              <div>
                <p className="font-display text-2xl font-extrabold text-[#05060A] dark:text-white tabular-nums">
                  7+ Thn
                </p>
                <p className="mt-0.5 text-[11px] sm:text-xs text-[#4F5565] dark:text-white/60">
                  Pengalaman
                </p>
              </div>
              <div>
                <p className="font-display text-2xl font-extrabold text-[#05060A] dark:text-white tabular-nums">
                  6.490
                </p>
                <p className="mt-0.5 text-[11px] sm:text-xs text-[#4F5565] dark:text-white/60">
                  Pengikut IG
                </p>
              </div>
              <div>
                <p className="font-display text-2xl font-extrabold text-[#05060A] dark:text-white tabular-nums">
                  4.9 / 5
                </p>
                <p className="mt-0.5 text-[11px] sm:text-xs text-[#4F5565] dark:text-white/60">
                  Rating Klien
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBookNow}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#05060A] hover:bg-[#191C26] text-white dark:bg-white dark:hover:bg-[#EAF1FF] dark:text-[#05060A] px-6 py-3 text-xs sm:text-sm font-semibold transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0"
              >
                Booking dengan {BARBER_PROFILE.barberName}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <a
                href={BARBER_PROFILE.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-black/15 dark:border-white/15 bg-black/4 dark:bg-white/6 px-4 py-3 text-xs sm:text-sm font-semibold text-[#05060A] dark:text-white hover:border-[#243BFF] hover:text-[#243BFF] dark:hover:border-white dark:hover:bg-white/12 transition-colors whitespace-nowrap shrink-0"
              >
                <Instagram className="h-4 w-4" aria-hidden="true" />
                {BARBER_PROFILE.handle}
              </a>
            </div>
          </motion.div>

          {/* Right Structured Professional Info Cards */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.06 }}
            className="lg:col-span-7"
          >
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="luxury-card rounded-2xl p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold text-[#243BFF] dark:text-[#8EA0FF]">
                  <Scissors className="h-4 w-4" aria-hidden="true" />
                  Spesialisasi
                </dt>
                <dd className="mt-2.5 text-sm font-medium text-[#05060A] dark:text-white leading-relaxed">
                  {BARBER_PROFILE.specialization}
                </dd>
              </div>

              <div className="luxury-card rounded-2xl p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold text-[#243BFF] dark:text-[#8EA0FF]">
                  <Award className="h-4 w-4" aria-hidden="true" />
                  Pengalaman Kerja
                </dt>
                <dd className="mt-2.5 text-sm font-medium text-[#05060A] dark:text-white leading-relaxed">
                  {BARBER_PROFILE.experience}
                </dd>
              </div>

              <div className="luxury-card rounded-2xl p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold text-[#243BFF] dark:text-[#8EA0FF]">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  Area Layanan
                </dt>
                <dd className="mt-2.5 text-sm font-medium text-[#05060A] dark:text-white">
                  {BARBER_PROFILE.location}
                </dd>
                <dd className="mt-1 text-xs text-[#4F5565] dark:text-white/55">
                  Reservasi Privat 1-on-1 &amp; Home Service
                </dd>
              </div>

              <div className="luxury-card rounded-2xl p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold text-[#243BFF] dark:text-[#8EA0FF]">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  Jam Operasional
                </dt>
                <dd className="mt-2.5 font-mono text-sm font-semibold text-[#05060A] dark:text-white tabular-nums">
                  {BARBER_PROFILE.operatingHours}
                </dd>
                <dd className="mt-1 text-xs text-[#4F5565] dark:text-white/55">
                  Central Indonesia Time · Reservasi real-time
                </dd>
              </div>

              <div className="sm:col-span-2 luxury-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <dt className="flex items-center gap-2 text-xs font-semibold text-[#243BFF] dark:text-[#8EA0FF]">
                    <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                    Reservasi &amp; Informasi Resmi
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-[#05060A] dark:text-white">
                    Formulir Reservasi Online · Instagram{' '}
                    <a
                      href={BARBER_PROFILE.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#243BFF] dark:text-[#8EA0FF] hover:underline"
                    >
                      {BARBER_PROFILE.handle}
                    </a>
                  </dd>
                </div>

                <span className="text-xs font-medium text-[#4F5565] dark:text-white/60">
                  Khusus Reservasi Kapster {BARBER_PROFILE.barberName}
                </span>
              </div>
            </dl>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
