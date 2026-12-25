import React, { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { BARBER_PROFILE, BARBER_SERVICES, type BarberService, type ServiceId } from '../data/catalog';
import type { ThemeMode } from '../hooks/useTheme';

interface ServicesSectionProps {
  theme: ThemeMode;
  services?: BarberService[];
  selectedServiceId: ServiceId;
  onSelectService: (serviceId: ServiceId) => void;
  onJumpToSchedule: () => void;
  onJumpToReservation: () => void;
}

function formatCompactRupiah(amount: number): string {
  if (amount >= 1000 && amount % 1000 === 0) {
    return `Rp ${amount / 1000}K`;
  }
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export const ServicesSection: React.FC<ServicesSectionProps> = ({
  theme,
  services = BARBER_SERVICES,
  selectedServiceId,
  onSelectService,
  onJumpToSchedule,
  onJumpToReservation,
}) => {
  const [showComboPackages, setShowComboPackages] = useState(false);
  const isDark = theme === 'dark';

  const serviceList = services.length > 0 ? services : BARBER_SERVICES;
  const primaryServices = useMemo(
    () => serviceList.filter((s) => s.tier !== 'combo'),
    [serviceList]
  );
  const comboServices = useMemo(
    () => serviceList.filter((s) => s.tier === 'combo'),
    [serviceList]
  );
  const hasBothTiers = primaryServices.length > 0 && comboServices.length > 0;

  const displayedServices: BarberService[] = useMemo(() => {
    if (!hasBothTiers) return serviceList;
    return showComboPackages ? comboServices : primaryServices;
  }, [hasBothTiers, serviceList, showComboPackages, comboServices, primaryServices]);

  return (
    <section
      id="layanan"
      className="scroll-mt-16 relative overflow-hidden bg-white dark:bg-black text-[#05060A] dark:text-white py-14 lg:py-20 border-y border-black/10 dark:border-white/10 transition-colors duration-300"
    >
      {/* Luminous Curved Cobalt-Cyan Arc Backdrop (Adapted for Pure White Light Mode & Pitch Black Dark Mode) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <svg
          viewBox="0 0 1440 960"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          fill="none"
        >
          <defs>
            <filter id="saanbiPricingBlurLg" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="56" />
            </filter>
            <filter id="saanbiPricingBlurMd" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="24" />
            </filter>
            <filter id="saanbiPricingBlurSm" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="8" />
            </filter>
            <filter id="saanbiPricingGrain">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.78"
                numOctaves="3"
                stitchTiles="stitch"
              />
              <feColorMatrix type="saturate" values="0" />
            </filter>

            <linearGradient id="saanbiArcBlue" x1="880" y1="20" x2="430" y2="920" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={isDark ? '#0C26C4' : '#3B66FF'} />
              <stop offset="32%" stopColor={isDark ? '#1B6EF3' : '#5E9DFF'} />
              <stop offset="56%" stopColor={isDark ? '#72D9FF' : '#9CE2FF'} />
              <stop offset="76%" stopColor={isDark ? '#155AD9' : '#4E82FF'} />
              <stop offset="100%" stopColor={isDark ? '#0A239E' : '#85AEFF'} />
            </linearGradient>

            <linearGradient id="saanbiArcCyan" x1="940" y1="80" x2="460" y2="880" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1E52E8" stopOpacity={isDark ? 0.85 : 0.4} />
              <stop offset="36%" stopColor="#5ECBFF" stopOpacity={isDark ? 0.95 : 0.48} />
              <stop offset="58%" stopColor={isDark ? '#E6FAFF' : '#B5ECFF'} stopOpacity={isDark ? 0.95 : 0.52} />
              <stop offset="78%" stopColor="#3CB7F8" stopOpacity={isDark ? 0.9 : 0.42} />
              <stop offset="100%" stopColor="#1238B8" stopOpacity={isDark ? 0.65 : 0.24} />
            </linearGradient>
          </defs>

          <path
            d="M 865 -60 C 1105 140, 1085 430, 810 615 C 570 775, 425 815, 430 1010"
            stroke="url(#saanbiArcBlue)"
            strokeWidth="220"
            strokeLinecap="round"
            opacity={isDark ? 0.82 : 0.34}
            filter="url(#saanbiPricingBlurLg)"
          />

          <path
            d="M 885 -20 C 1080 175, 1040 435, 795 600 C 565 755, 445 820, 470 985"
            stroke="url(#saanbiArcCyan)"
            strokeWidth="108"
            strokeLinecap="round"
            opacity={isDark ? 0.88 : 0.38}
            filter="url(#saanbiPricingBlurMd)"
          />

          <path
            d="M 940 165 C 1020 335, 955 510, 740 625 C 545 730, 448 805, 445 945"
            stroke={isDark ? '#EBFBFF' : '#38BDF8'}
            strokeWidth="22"
            strokeLinecap="round"
            opacity={isDark ? 0.72 : 0.25}
            filter="url(#saanbiPricingBlurSm)"
          />

          <ellipse
            cx="495"
            cy="885"
            rx="165"
            ry="135"
            fill="#2889EB"
            opacity={isDark ? 0.62 : 0.22}
            filter="url(#saanbiPricingBlurLg)"
          />
          <ellipse
            cx="450"
            cy="860"
            rx="78"
            ry="62"
            fill="#CBEFFF"
            opacity={isDark ? 0.48 : 0.24}
            filter="url(#saanbiPricingBlurMd)"
          />

          <rect
            width="1440"
            height="960"
            filter="url(#saanbiPricingGrain)"
            opacity={isDark ? 0.065 : 0.025}
          />
        </svg>
      </div>

      {/* Main Content Stage */}
      <div className="relative z-10 mx-auto max-w-[1060px] px-4 sm:px-6">
        {/* Giant Display Typography Sitting Behind the Upper Edge of the Frosted Glass Cards */}
        <div className="relative z-0 mx-auto max-w-[880px] select-none -mb-3 sm:-mb-6 lg:-mb-9 pt-1">
          <div className="flex justify-end pr-2 sm:pr-8 lg:pr-12 -mb-1 sm:-mb-3">
            <span className="font-display text-2xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight bg-gradient-to-r from-[#05060A] via-[#243BFF] to-[#0EA5E9] dark:from-[#E6F8FF] dark:via-[#7DD3FC] dark:to-[#2563EB] bg-clip-text text-transparent">
              {BARBER_PROFILE.shortBrand}
            </span>
          </div>

          <h2
            className="text-center font-display font-bold tracking-[-0.045em] leading-[0.88] bg-gradient-to-r from-[#05060A] via-[#243BFF] to-[#0EA5E9] dark:from-[#112566] dark:via-[#3478D7] dark:to-[#98E2FF] bg-clip-text text-transparent"
            style={{ fontSize: 'clamp(4.4rem, 13.8vw, 11rem)' }}
          >
            Pricing
          </h2>
          <p className="sr-only">
            Daftar Harga dan Layanan Cukur Resmi {BARBER_PROFILE.brandName} ({BARBER_PROFILE.handle})
          </p>
        </div>

        {/* Frosted Glass Pricing Cards */}
        <div
          className={`relative z-10 grid grid-cols-1 gap-6 items-stretch ${
            displayedServices.length === 1
              ? 'max-w-[380px] mx-auto'
              : displayedServices.length === 2
                ? 'lg:grid-cols-2 max-w-[720px] mx-auto'
                : 'lg:grid-cols-3'
          }`}
        >
          {displayedServices.map((service, idx) => {
            const isFeaturedRight = displayedServices.length >= 3 && idx === 2;
            const isSelected = selectedServiceId === service.id;
            const cardTitle = service.name;
            const compactPrice = formatCompactRupiah(service.price);

            return (
              <motion.article
                key={service.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.42, delay: idx * 0.06 }}
                className={`rounded-[30px] p-7 sm:p-8 flex flex-col justify-between min-h-[480px] sm:min-h-[515px] transition-all duration-200 ${
                  isFeaturedRight ? 'pricing-glass-pro' : 'pricing-glass-card'
                }`}
              >
                <div>
                  <h3 className="font-display text-[21px] sm:text-[22px] font-normal leading-tight tracking-tight text-[#05060A] dark:text-white/95 lg:min-h-[56px]">
                    {cardTitle}
                  </h3>

                  <div className="mt-1.5 flex items-baseline gap-1 font-display tabular-nums">
                    <span className="text-[36px] sm:text-[42px] font-semibold tracking-[-0.03em] leading-none text-[#05060A] dark:text-white">
                      {compactPrice}
                    </span>
                    <span className="text-xl sm:text-2xl font-normal text-[#4A5164] dark:text-white/55">
                      /{service.durationMinutes}m
                    </span>
                  </div>

                  <p className="mt-4 text-xs sm:text-[13px] leading-relaxed text-[#4A5164] dark:text-white/70 min-h-[54px]">
                    {service.description}
                  </p>

                  <ul className="mt-6 space-y-3.5">
                    {service.includes.slice(0, 5).map((benefit, bIdx) => (
                      <li key={bIdx} className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/8 border border-black/10 text-[#05060A] dark:bg-white/16 dark:border-white/14 dark:text-white"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        </span>
                        <span className="text-xs sm:text-[13px] text-[#1D2230] dark:text-white/88 leading-snug">
                          {benefit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Centered High-Contrast Pill Action Button */}
                <div className="mt-9 flex justify-center">
                  <button
                    type="button"
                    onClick={() => onSelectService(service.id)}
                    aria-label={`Pilih layanan ${service.name} harga ${compactPrice}`}
                    className={`w-full max-w-[205px] rounded-full py-3 px-6 text-xs sm:text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#243BFF] text-white ring-2 ring-[#243BFF]/30 dark:bg-[#D8F3FF] dark:text-[#05070D] dark:ring-white shadow-[0_12px_32px_-8px_rgba(36,59,255,0.45)] dark:shadow-[0_12px_32px_-8px_rgba(122,224,255,0.65)]'
                        : 'bg-[#05060A] hover:bg-[#1A1D28] text-white dark:bg-white dark:hover:bg-[#EAF6FF] dark:text-[#05070D] shadow-[0_12px_28px_-8px_rgba(5,6,10,0.28)] dark:shadow-[0_12px_28px_-8px_rgba(255,255,255,0.4)]'
                    }`}
                  >
                    {isSelected ? 'Layanan Dipilih ✓' : 'Pilih Layanan'}
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* Bottom-Left Pill Toggle Switch */}
        <div className="relative z-10 mt-8 flex flex-wrap items-center justify-between gap-4">
          {hasBothTiers ? (
            <div className="inline-flex items-center gap-3.5">
              <button
                type="button"
                role="switch"
                aria-checked={showComboPackages}
                aria-label="Tampilkan paket tambahan lainnya"
                onClick={() => setShowComboPackages((prev) => !prev)}
                className="relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-black/75 bg-white p-1 transition-colors hover:border-black dark:border-white/80 dark:bg-black/55 dark:hover:border-white"
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-[#05060A] dark:bg-white transition-transform duration-200 ${
                    showComboPackages ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => setShowComboPackages((prev) => !prev)}
                className="text-left text-sm sm:text-base font-normal text-[#05060A] hover:text-[#243BFF] dark:text-white/90 dark:hover:text-white transition-colors"
              >
                Paket Tambahan
                <span className="ml-2 text-xs text-[#4A5164] dark:text-white/50 font-mono">
                  {showComboPackages
                    ? `(${comboServices.length} layanan)`
                    : `(${primaryServices.length} layanan)`}
                </span>
              </button>
            </div>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onJumpToSchedule}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#3F4557] hover:text-[#05060A] dark:text-white/75 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <span>Lihat Jadwal Real-Time WITA</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Subtle Bottom Rounded Hairline Strip */}
        <div className="relative z-10 mt-10 rounded-[26px] border border-black/12 bg-white/80 dark:border-white/22 dark:bg-black/50 backdrop-blur-md px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#4A5164] dark:text-white/70">
          <p className="leading-relaxed">
            <strong className="font-semibold text-[#05060A] dark:text-white">
              Reservasi Privat Kapster {BARBER_PROFILE.barberName} ({BARBER_PROFILE.handle})
            </strong>
            <span aria-hidden="true" className="mx-2 text-black/25 dark:text-white/30">·</span>
            <span>{BARBER_PROFILE.operatingHours}</span>
            <span aria-hidden="true" className="mx-2 text-black/25 dark:text-white/30">·</span>
            <span>Pembayaran langsung setelah sesi (QRIS, Transfer, Tunai)</span>
          </p>
          <button
            type="button"
            onClick={onJumpToReservation}
            className="inline-flex items-center gap-1.5 font-semibold text-[#243BFF] hover:text-[#05060A] dark:text-[#9CE3FF] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <span>Langsung Reservasi</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
};
