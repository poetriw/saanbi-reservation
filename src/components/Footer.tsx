import React from 'react';
import { Instagram, Phone } from 'lucide-react';
import { BARBER_PROFILE } from '../data/catalog';
import { PWAInstallButton } from './PWAControls';
import { SaanbiLogo } from './SaanbiLogo';

interface FooterProps {
  onNavigateHome: (sectionId?: string) => void;
  onOpenAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigateHome, onOpenAdmin }) => {
  return (
    <footer className="bg-white dark:bg-black text-[#05060A] dark:text-white border-t border-black/10 dark:border-white/10 py-12 transition-colors duration-300">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-8 border-b border-black/10 dark:border-white/10">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center text-[#05060A] dark:text-white">
                <SaanbiLogo className="h-8 w-8" />
              </span>
              <p className="font-display text-lg font-extrabold tracking-tight text-[#05060A] dark:text-white">
                {BARBER_PROFILE.brandName}
              </p>
            </div>
            <p className="mt-2 text-sm text-[#4A5164] dark:text-white/65">
              {BARBER_PROFILE.fullName} ({BARBER_PROFILE.handle}) · {BARBER_PROFILE.location}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-[#3F4557] dark:text-white/75">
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
                  onNavigateHome(item.id);
                }}
                className="hover:text-[#05060A] dark:hover:text-white transition-colors"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hover:text-[#243BFF] dark:hover:text-[#8EA0FF] font-semibold transition-colors"
            >
              Admin
            </button>
            <a
              href={BARBER_PROFILE.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#05060A] hover:text-[#243BFF] dark:text-white dark:hover:text-[#8EA0FF] transition-colors"
            >
              <Instagram className="h-4 w-4 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
              {BARBER_PROFILE.handle}
            </a>
            <PWAInstallButton variant="footer" />
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#4A5164] dark:text-white/55">
          <p>© {new Date().getFullYear()} SAANBI BARBER RESERVATION. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-[#243BFF] dark:text-[#8EA0FF]" aria-hidden="true" />
              {BARBER_PROFILE.displayPhone} · {BARBER_PROFILE.directPhone}
            </span>
            <span aria-hidden="true">·</span>
            <span>{BARBER_PROFILE.operatingHours}</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
