import { useEffect, useMemo, useState } from 'react';
import {
  type BlockedDateRecord,
  type CustomSlotRecord,
  type PublicSlotRecord,
  type ServiceId,
} from './data/catalog';
import {
  computeSlotsForDate,
  formatLocalDateISO,
  loadCustomerBookingHistory,
  removeCustomerBookingFromHistory,
  saveCustomerBookingToHistory,
  type CustomerBookingHistoryItem,
  type ReservationFormInput,
} from './utils/bookingLogic';
import { useTheme } from './hooks/useTheme';
import {
  createAtomicReservation,
  subscribeBlockedDates,
  subscribeCustomSlots,
  subscribePublicSlots,
} from './lib/firestoreService';
import { LoadingScreen } from './components/LoadingScreen';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { BarberProfileSection } from './components/BarberProfileSection';
import { ScheduleSection } from './components/ScheduleSection';
import {
  ReservationSection,
  type ReservationSubmitOutcome,
} from './components/ReservationSection';
import { BookingHistorySection } from './components/BookingHistorySection';
import { ServicesSection } from './components/ServicesSection';
import { Footer } from './components/Footer';
import { HiddenAdminPage } from './components/HiddenAdminPage';
import { OfflineIndicator } from './components/PWAControls';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton';

const HIDDEN_ADMIN_PATH = '/saanbi-kelola-x9';

function isHiddenAdminPathname(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === HIDDEN_ADMIN_PATH;
}

export default function App() {
  const todayIso = useMemo(() => formatLocalDateISO(new Date()), []);
  const { theme, toggleTheme } = useTheme();

  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const isHiddenAdminRoute = isHiddenAdminPathname(pathname);

  const [introFinished, setIntroFinished] = useState(false);

  // Ensure /admin or /login never expose any admin surface and cleanly normalize to /
  useEffect(() => {
    const clean = pathname.replace(/\/+$/, '').toLowerCase();
    if (clean === '/admin' || clean === '/login') {
      window.history.replaceState({}, '', '/');
      setPathname('/');
    }
  }, [pathname]);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Booking selection shared between Schedule, Services, and Reservation Form
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId>('haircut');

  // Customer local booking history (device-local, zero PII exposure)
  const [customerHistory, setCustomerHistory] = useState<CustomerBookingHistoryItem[]>(() =>
    loadCustomerBookingHistory()
  );

  // Live Firestore schedule state (non-PII public collections)
  const [publicSlots, setPublicSlots] = useState<PublicSlotRecord[]>([]);
  const [blockedDates, setBlockedDates] = useState<BlockedDateRecord[]>([]);
  const [customSlots, setCustomSlots] = useState<CustomSlotRecord[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(true);

  // Subscribe to Public Schedule Collections (Real-time availability, zero PII)
  useEffect(() => {
    if (isHiddenAdminRoute) return;

    let slotsLoaded = false;
    const markLoaded = () => {
      if (!slotsLoaded) {
        slotsLoaded = true;
        setLoadingSchedule(false);
      }
    };

    const unsubSlots = subscribePublicSlots(
      (data) => {
        setPublicSlots(data);
        markLoaded();
      },
      () => {
        markLoaded();
      }
    );

    const unsubBlocked = subscribeBlockedDates((data) => {
      setBlockedDates(data);
    });

    const unsubCustom = subscribeCustomSlots((data) => {
      setCustomSlots(data);
    });

    const timer = setTimeout(markLoaded, 2500);

    return () => {
      clearTimeout(timer);
      unsubSlots();
      unsubBlocked();
      unsubCustom();
    };
  }, [isHiddenAdminRoute]);

  // Compute available slots for today to show live count in Hero
  const availableTodayCount = useMemo(() => {
    const slots = computeSlotsForDate({
      date: todayIso,
      selectedSlotKey: null,
      publicSlots,
      blockedDates,
      customSlots,
      now: new Date(),
    });
    return slots.filter((s) => s.state === 'available').length;
  }, [todayIso, publicSlots, blockedDates, customSlots]);

  const scrollToSection = (sectionId?: string) => {
    if (!sectionId) return;
    requestAnimationFrame(() => {
      if (sectionId === 'beranda') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const handleSelectSlotFromSchedule = (date: string, time: string) => {
    setSelectedDate(date);
    setSelectedTime(time);
    scrollToSection('reservasi');
  };

  const handleSelectServiceFromMenu = (serviceId: ServiceId) => {
    setSelectedServiceId(serviceId);
    scrollToSection('reservasi');
  };

  const handleSubmitReservation = async (
    input: ReservationFormInput
  ): Promise<ReservationSubmitOutcome> => {
    // 1. Atomic Firestore booking + public slot lock
    const created = await createAtomicReservation(input);

    // 2. Optimistically reflect locked slot immediately alongside onSnapshot
    setPublicSlots((prev) => {
      if (prev.some((s) => s.slotKey === created.slotKey)) return prev;
      return [
        ...prev,
        {
          slotKey: created.slotKey,
          date: created.date,
          time: created.time,
          status: 'booked',
          bookingId: created.id,
          serviceId: created.serviceId,
        },
      ];
    });

    // 3. Forward to backend relay for Google Apps Script Spreadsheet & WhatsApp notification
    let statusMessage = 'Data berhasil disimpan dan konfirmasi telah dikirim';
    let sheetsSynced = false;
    let whatsappNotified = false;

    try {
      const res = await fetch('/api/reservations/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingCode: created.bookingCode,
          fullName: created.fullName,
          whatsapp: created.whatsapp,
          date: created.date,
          time: created.time,
          serviceName: created.serviceName,
          notes: created.notes,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          statusMessage?: string;
          integrations?: { sheetsSynced?: boolean; whatsappNotified?: boolean };
        };
        if (data.statusMessage) statusMessage = data.statusMessage;
        sheetsSynced = Boolean(data.integrations?.sheetsSynced);
        whatsappNotified = Boolean(data.integrations?.whatsappNotified);
      }
    } catch {
      // Firestore booking already committed safely; keep required status message
    }

    // 4. Persist to customer's local device Booking History
    const updatedHistory = saveCustomerBookingToHistory({
      id: created.id,
      bookingCode: created.bookingCode,
      fullName: created.fullName,
      whatsapp: created.whatsapp,
      serviceName: created.serviceName,
      price: created.price,
      date: created.date,
      time: created.time,
      notes: created.notes,
      status: created.status,
      createdAtIso: created.createdAtIso,
      sheetsSynced,
      whatsappNotified,
    });
    setCustomerHistory(updatedHistory);

    return {
      booking: created,
      statusMessage,
      sheetsSynced,
      whatsappNotified,
    };
  };

  if (isHiddenAdminRoute) {
    return (
      <HiddenAdminPage
        theme={theme}
        onToggleTheme={toggleTheme}
        onBackToPublic={() => {
          window.history.pushState({}, '', '/');
          setPathname('/');
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-white text-[#05060A] dark:bg-black dark:text-white flex flex-col transition-colors duration-300">
      <LoadingScreen onComplete={() => setIntroFinished(true)} />

      <Navbar
        theme={theme}
        introFinished={introFinished}
        onToggleTheme={toggleTheme}
        onNavigateHome={scrollToSection}
      />

      <main className="flex-1">
        <HeroSection
          theme={theme}
          availableTodayCount={availableTodayCount}
          onBookNow={() => scrollToSection('reservasi')}
          onViewSchedule={() => scrollToSection('jadwal')}
          onQuickSelectService={handleSelectServiceFromMenu}
        />

        <ReservationSection
          selectedDate={selectedDate}
          selectedTime={selectedTime}
          selectedServiceId={selectedServiceId}
          publicSlots={publicSlots}
          blockedDates={blockedDates}
          customSlots={customSlots}
          onChangeDate={setSelectedDate}
          onChangeTime={setSelectedTime}
          onChangeService={setSelectedServiceId}
          onSubmitReservation={handleSubmitReservation}
        />

        <ServicesSection
          theme={theme}
          selectedServiceId={selectedServiceId}
          onSelectService={handleSelectServiceFromMenu}
          onJumpToSchedule={() => scrollToSection('jadwal')}
          onJumpToReservation={() => scrollToSection('reservasi')}
        />

        <ScheduleSection
          selectedDate={selectedDate}
          selectedTime={selectedTime}
          selectedServiceId={selectedServiceId}
          publicSlots={publicSlots}
          blockedDates={blockedDates}
          customSlots={customSlots}
          loadingSchedule={loadingSchedule}
          onSelectDate={(date) => {
            setSelectedDate(date);
            setSelectedTime('');
          }}
          onSelectSlot={handleSelectSlotFromSchedule}
          onSelectServiceFilter={(sid) => setSelectedServiceId(sid)}
        />

        <BookingHistorySection
          history={customerHistory}
          onRemoveItem={(code) => setCustomerHistory(removeCustomerBookingFromHistory(code))}
          onBookAgain={() => scrollToSection('reservasi')}
        />

        <BarberProfileSection
          theme={theme}
          onBookNow={() => scrollToSection('reservasi')}
        />
      </main>

      <Footer onNavigateHome={scrollToSection} />

      <FloatingWhatsAppButton />
      <OfflineIndicator />
    </div>
  );
}
