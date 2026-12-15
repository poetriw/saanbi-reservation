import React, { useEffect, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import { SaanbiLogo } from './SaanbiLogo';

export type ActiveRoute = 'home' | 'admin';

interface NavbarProps {
  activeRoute: ActiveRoute;
  theme: ThemeMode;
  introFinished: boolean;
  onToggleTheme: () => void;
  onNavigateHome: (sectionId?: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeRoute,
  theme,
  introFinished,
  onToggleTheme,
  onNavigateHome,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [logoHovered, setLogoHovered] = useState(false);
  const isDark = theme === 'dark';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLinkClick = (sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigateHome(sectionId);
  };

  const isOverlayTop = !scrolled && !mobileMenuOpen && activeRoute === 'home';

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 h-16 transition-all duration-300 ${
        isOverlayTop
          ? 'bg-transparent border-b border-transparent'
          : 'bg-white/90 dark:bg-black/85 backdrop-blur-xl border-b border-black/10 dark:border-white/10'
      }`}
    >
      <div className="relative mx-auto flex h-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-8">
        {/* Left Zone: Desktop Nav Links / Mobile Hamburger */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/15 bg-black/5 text-[#05060A] dark:border-white/15 dark:bg-white/8 dark:text-white"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-7 text-xs sm:text-[13px] font-medium text-[#05060A]/80 dark:text-white/80"
          >
            {[
              { id: 'reservasi', label: 'Reservasi' },
              { id: 'layanan', label: 'Layanan' },
              { id: 'jadwal', label: 'Jadwal' },
              { id: 'kapster', label: 'Kapster' },
            ].map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.id);
                }}
                className="whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#05060A] dark:hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        {/* Center Zone: Adapted SAANBI S-Scissors Monogram (Docked Target on Desktop & Mobile) */}
        <a
          href="#beranda"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('beranda');
          }}
          onMouseEnter={() => setLogoHovered(true)}
          onMouseLeave={() => setLogoHovered(false)}
          aria-label="SAANBI — Beranda"
          className="absolute left-1/2 -translate-x-1/2 inline-flex items-center justify-center text-[#05060A] dark:text-white transition-transform duration-200 hover:scale-105"
        >
          <span
            id="saanbi-navbar-logo-anchor"
            className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center transition-opacity duration-150 ${
              introFinished ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <SaanbiLogo className="h-full w-full" bladeAngle={logoHovered ? 11 : 0} />
          </span>
        </a>

        {/* Right Zone: Theme Switch + Electric Royal Blue Pill CTA (Admin removed from Navbar) */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
            title={isDark ? 'Ubah ke Mode Terang (Putih)' : 'Ubah ke Mode Gelap (Hitam)'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/15 bg-black/5 text-[#05060A] hover:bg-black/10 dark:border-white/20 dark:bg-white/8 dark:text-white/90 dark:hover:bg-white/16 transition-colors shrink-0"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => handleLinkClick('reservasi')}
            className="rounded-full bg-[#243BFF] hover:bg-[#1A30E8] px-4 sm:px-5 py-2 text-xs sm:text-[13px] font-semibold text-white transition-all shadow-[0_0_24px_rgba(36,59,255,0.45)] hover:-translate-y-0.5 whitespace-nowrap shrink-0"
          >
            Book Now
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer (Admin removed from Navbar) */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-black/10 dark:border-white/10 bg-white/98 dark:bg-black/95 backdrop-blur-xl px-4 py-4">
          <nav aria-label="Navigasi Mobile" className="flex flex-col gap-1">
            {[
              { id: 'beranda', label: 'Beranda' },
              { id: 'reservasi', label: 'Form Reservasi' },
              { id: 'layanan', label: 'Layanan & Harga' },
              { id: 'jadwal', label: 'Jadwal Booking' },
              { id: 'kapster', label: 'Profil Kapster' },
            ].map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.id);
                }}
                className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#05060A]/85 hover:bg-black/5 hover:text-[#05060A] dark:text-white/85 dark:hover:bg-white/10 dark:hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
};
