import React from 'react';
import { MessageCircle } from 'lucide-react';
import { BARBER_PROFILE } from '../data/catalog';

export const FloatingWhatsAppButton: React.FC = () => {
  const quickText = encodeURIComponent(
    `Halo Kak ${BARBER_PROFILE.handle}, saya ingin bertanya mengenai jadwal reservasi cukur.`
  );
  const href = `https://wa.me/${BARBER_PROFILE.whatsappNumber}?text=${quickText}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat WhatsApp Kapster ${BARBER_PROFILE.handle} (${BARBER_PROFILE.displayPhone})`}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#1630E8] to-[#3B50F6] hover:from-[#1127C7] hover:to-[#293EE8] text-white border border-white/25 px-4 py-3 text-xs sm:text-sm font-semibold shadow-xl hover:scale-105 transition-transform cobalt-glow"
    >
      <MessageCircle className="h-5 w-5 text-white" aria-hidden="true" />
      <span className="hidden sm:inline">WhatsApp Kapster</span>
    </a>
  );
};
