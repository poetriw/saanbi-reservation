import React, { useState } from 'react';
import { ArrowUpRight, Scissors } from 'lucide-react';
import { motion } from 'motion/react';
import { BARBER_PROFILE, type ServiceId } from '../data/catalog';
import type { ThemeMode } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAControls';

interface HeroSectionProps {
  theme: ThemeMode;
  availableTodayCount: number;
  onBookNow: () => void;
  onViewSchedule: () => void;
  onQuickSelectService: (serviceId: ServiceId) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  theme,
  availableTodayCount,
  onBookNow,
  onViewSchedule,
  onQuickSelectService,
}) => {
  const [portraitError, setPortraitError] = useState(false);
  const isDark = theme === 'dark';

  return (
    <section
      id="beranda"
      className="scroll-mt-16 relative overflow-hidden bg-white dark:bg-black text-[#05060A] dark:text-white pt-22 sm:pt-24 lg:pt-[86px] pb-0 transition-colors duration-300"
    >
      {/* Unified Full-Bleed Atmospheric Halo + Seamless Portrait Spotlight (Zero Box Clipping!) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          fill="none"
        >
          <defs>
            <filter id="heroBlurXl" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="74" />
            </filter>
            <filter id="heroBlurMd" x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="38" />
            </filter>
            <filter id="heroBlurSm" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="18" />
            </filter>

            <linearGradient id="heroRingDark" x1="80" y1="50" x2="1340" y2="760" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F5F7FF" />
              <stop offset="18%" stopColor="#8B9DFF" />
              <stop offset="46%" stopColor="#2337F5" />
              <stop offset="76%" stopColor="#1322B8" />
              <stop offset="100%" stopColor="#08105E" />
            </linearGradient>

            <linearGradient id="heroRingLight" x1="80" y1="50" x2="1340" y2="760" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6B83FF" />
              <stop offset="22%" stopColor="#435BFF" />
              <stop offset="52%" stopColor="#7A96FF" />
              <stop offset="80%" stopColor="#9AB6FF" />
              <stop offset="100%" stopColor="#C8DAFF" />
            </linearGradient>

            <radialGradient id="heroBottomGlowDark" cx="50%" cy="84%" r="62%">
              <stop offset="0%" stopColor="#2B49FF" stopOpacity="0.62" />
              <stop offset="32%" stopColor="#192FD4" stopOpacity="0.44" />
              <stop offset="64%" stopColor="#0B146B" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="heroBottomGlowLight" cx="50%" cy="84%" r="60%">
              <stop offset="0%" stopColor="#3B5BFF" stopOpacity="0.30" />
              <stop offset="36%" stopColor="#7C9BFF" stopOpacity="0.20" />
              <stop offset="68%" stopColor="#CFE0FF" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="heroPortraitAuraDark" cx="50%" cy="74%" r="32%">
              <stop offset="0%" stopColor="#A6E0FF" stopOpacity="0.54" />
              <stop offset="26%" stopColor="#427BFF" stopOpacity="0.46" />
              <stop offset="56%" stopColor="#1D36E0" stopOpacity="0.22" />
              <stop offset="82%" stopColor="#0A1366" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="heroPortraitAuraLight" cx="50%" cy="74%" r="34%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
              <stop offset="30%" stopColor="#B8D4FF" stopOpacity="0.56" />
              <stop offset="62%" stopColor="#5C7CFF" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="heroTopLeftBloomDark" cx="10%" cy="14%" r="36%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
              <stop offset="28%" stopColor="#B8C3FF" stopOpacity="0.64" />
              <stop offset="62%" stopColor="#2B3FFF" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="heroTopLeftBloomLight" cx="10%" cy="14%" r="38%">
              <stop offset="0%" stopColor="#243BFF" stopOpacity="0.46" />
              <stop offset="34%" stopColor="#6D87FF" stopOpacity="0.32" />
              <stop offset="68%" stopColor="#B8CAFF" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Smooth lower atmospheric floor glow */}
          <rect
            width="1440"
            height="900"
            fill={isDark ? 'url(#heroBottomGlowDark)' : 'url(#heroBottomGlowLight)'}
          />

          {/* Sweeping Giant Ring Arc framing the upper-center */}
          <ellipse
            cx="710"
            cy="185"
            rx="665"
            ry="495"
            stroke={isDark ? 'url(#heroRingDark)' : 'url(#heroRingLight)'}
            strokeWidth="128"
            opacity={isDark ? 0.72 : 0.34}
            filter="url(#heroBlurXl)"
          />
          <ellipse
            cx="710"
            cy="185"
            rx="650"
            ry="480"
            stroke={isDark ? 'url(#heroRingDark)' : 'url(#heroRingLight)'}
            strokeWidth="52"
            opacity={isDark ? 0.76 : 0.36}
            filter="url(#heroBlurMd)"
          />

          {/* Radiant upper-left highlight crest */}
          <ellipse
            cx="115"
            cy="145"
            rx="240"
            ry="285"
            transform="rotate(-24 115 145)"
            fill={isDark ? 'url(#heroTopLeftBloomDark)' : 'url(#heroTopLeftBloomLight)'}
            filter="url(#heroBlurMd)"
          />
          <path
            d="M 85 -25 C 75 180, 155 345, 315 470"
            stroke={isDark ? '#EEF2FF' : '#4C63FF'}
            strokeWidth="44"
            strokeLinecap="round"
            opacity={isDark ? 0.56 : 0.24}
            filter="url(#heroBlurSm)"
          />

          {/* Clean central halo contrast behind headline */}
          <ellipse
            cx="720"
            cy="225"
            rx="460"
            ry="235"
            fill={isDark ? '#000000' : '#FFFFFF'}
            opacity={isDark ? 0.86 : 0.88}
            filter="url(#heroBlurMd)"
          />

          {/* Seamless Wide Organic Spotlight Behind Kak Saanbi (Unclipped, Smooth Fade to 0%) */}
          <rect
            width="1440"
            height="900"
            fill={isDark ? 'url(#heroPortraitAuraDark)' : 'url(#heroPortraitAuraLight)'}
          />
        </svg>
      </div>

      {/* Centered Editorial Headline + Kissing Dual Pill CTAs */}
      <div className="relative z-20 mx-auto max-w-[1200px] px-4 sm:px-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-2xl"
        >
          <h1
            className="font-display font-bold tracking-[-0.035em] text-[#05060A] dark:text-white leading-[1.04]"
            style={{ fontSize: 'clamp(2.45rem, 5.1vw, 4.25rem)' }}
          >
            Precision cuts,
            <br />
            effortless booking.
          </h1>

          <p className="mx-auto mt-4 max-w-[46ch] text-xs sm:text-sm md:text-[15px] text-[#3F4557] dark:text-white/75 leading-relaxed">
            {BARBER_PROFILE.shortBrand} adalah reservasi cukur privat individu bersama{' '}
            <strong className="font-semibold text-[#05060A] dark:text-white">
              {BARBER_PROFILE.fullName}
            </strong>{' '}
            ({BARBER_PROFILE.handle}) di {BARBER_PROFILE.location} — jadwal real-time WITA,
            Haircut + Wash, Haircut + Wash + Styling, hingga Home Service.
          </p>

          {/* Signature Kissing Dual Pill CTA Pair */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onBookNow}
                className="rounded-full bg-[#05060A] hover:bg-[#191C26] text-white dark:bg-white dark:hover:bg-[#E9F0FF] dark:text-[#04060E] px-7 sm:px-8 py-3 text-xs sm:text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 shadow-[0_12px_30px_-8px_rgba(5,6,10,0.35)] dark:shadow-[0_12px_34px_-8px_rgba(255,255,255,0.42)] whitespace-nowrap shrink-0"
              >
                Book Now
              </button>
              <button
                type="button"
                onClick={onViewSchedule}
                aria-label={`Lihat ${availableTodayCount} jadwal slot tersedia hari ini`}
                title={`Lihat jadwal (${availableTodayCount} slot tersedia hari ini)`}
                className="inline-flex h-[44px] w-[58px] items-center justify-center rounded-full bg-[#05060A] hover:bg-[#191C26] text-white dark:bg-white dark:hover:bg-[#E9F0FF] dark:text-[#04060E] transition-all duration-200 hover:-translate-y-0.5 shadow-[0_12px_30px_-8px_rgba(5,6,10,0.35)] dark:shadow-[0_12px_34px_-8px_rgba(255,255,255,0.42)] shrink-0"
              >
                <ArrowUpRight className="h-4 w-4 stroke-[2.25]" aria-hidden="true" />
              </button>
            </div>

            <PWAInstallButton />
          </div>

          {/* Quiet Unboxed Live Metadata Line */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-[#4A5164] dark:text-white/60">
            <button
              type="button"
              onClick={onViewSchedule}
              className="hover:text-[#05060A] dark:hover:text-white transition-colors font-mono tabular-nums"
            >
              {availableTodayCount} slot tersedia hari ini
            </button>
            <span aria-hidden="true" className="text-black/25 dark:text-white/25">·</span>
            <button
              type="button"
              onClick={() => onQuickSelectService('haircut-wash')}
              className="hover:text-[#05060A] dark:hover:text-white transition-colors"
            >
              Haircut + Wash Rp 95K
            </button>
            <span aria-hidden="true" className="text-black/25 dark:text-white/25">·</span>
            <button
              type="button"
              onClick={() => onQuickSelectService('delivery-haircut')}
              className="hover:text-[#05060A] dark:hover:text-white transition-colors"
            >
              Home Service Rp 500K
            </button>
          </div>
        </motion.div>
      </div>

      {/* Monumental Edge-to-Edge "SAANBI" Wordmark + Frameless Kak Saanbi Stage (NO overflow-hidden clipping!) */}
      <div className="relative z-10 mt-4 sm:mt-6 lg:mt-5 w-full min-h-[340px] sm:min-h-[410px] lg:min-h-[445px] flex items-end justify-center">
        {/* Layer 1: Full-Width Giant Wordmark Behind Kak Saanbi */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-x-0 bottom-[-0.04em] z-0 flex justify-center"
        >
          <span
            className="font-display font-bold tracking-[-0.045em] leading-[0.8] text-[#05060A] dark:text-white whitespace-nowrap transition-colors duration-300"
            style={{ fontSize: 'clamp(5.2rem, 23.5vw, 21.5rem)' }}
          >
            {BARBER_PROFILE.shortBrand}
          </span>
        </div>

        {/* Layer 2: Soft Unclipped Backlight Halo Separating Frameless Kak Saanbi from Wordmark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 z-10 w-[960px] max-w-[150vw] h-[560px] transition-opacity duration-300"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse 34% 50% at 50% 56%, rgba(120, 188, 255, 0.56) 0%, rgba(44, 86, 255, 0.34) 34%, rgba(14, 30, 148, 0.12) 60%, rgba(0, 0, 0, 0) 78%)'
              : 'radial-gradient(ellipse 34% 50% at 50% 56%, rgba(255, 255, 255, 0.96) 0%, rgba(196, 218, 255, 0.56) 36%, rgba(92, 124, 255, 0.14) 62%, rgba(255, 255, 255, 0) 78%)',
          }}
        />

        {/* Layer 3: FRAMELESS Kak Saanbi Cutout Portrait (Zero Card, Zero Border, Zero Bounding Edge, Seamless Bottom Blend) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.62, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-20 mx-auto flex justify-center items-end"
        >
          {!portraitError ? (
            <img
              src={BARBER_PROFILE.cutoutImage}
              alt={`Potret tanpa frame master kapster ${BARBER_PROFILE.fullName} (${BARBER_PROFILE.handle})`}
              referrerPolicy="no-referrer"
              onError={() => setPortraitError(true)}
              className="w-[245px] sm:w-[305px] lg:w-[345px] h-auto object-contain select-none"
              style={{
                filter: isDark ? 'contrast(1.04) brightness(1.03)' : 'contrast(1.03)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, #000000 0%, #000000 76%, rgba(0,0,0,0.45) 90%, transparent 100%)',
                maskImage:
                  'linear-gradient(to bottom, #000000 0%, #000000 76%, rgba(0,0,0,0.45) 90%, transparent 100%)',
              }}
            />
          ) : (
            <div className="flex h-[340px] w-[280px] flex-col items-center justify-center text-center">
              <Scissors className="h-12 w-12 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
              <p className="mt-4 font-display text-xl font-bold">{BARBER_PROFILE.fullName}</p>
              <p className="mt-1 text-xs opacity-75">{BARBER_PROFILE.handle}</p>
            </div>
          )}
        </motion.div>

        {/* Layer 4: Ultra-Smooth Grounding Mist Melting Seamlessly Into Next Pure-Black / Pure-White Section */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-24 sm:h-28 transition-colors duration-300"
          style={{
            background: isDark
              ? 'linear-gradient(to top, #000000 0%, rgba(0, 0, 0, 0.72) 42%, rgba(0, 0, 0, 0) 100%)'
              : 'linear-gradient(to top, #FFFFFF 0%, rgba(255, 255, 255, 0.78) 42%, rgba(255, 255, 255, 0) 100%)',
          }}
        />
      </div>
    </section>
  );
};
