import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  type BlockedDateRecord,
  type BookingRecord,
  type BookingStatus,
  type CustomSlotRecord,
  type PublicSlotRecord,
  type ServiceId,
} from './data/catalog';
import {
  computeSlotsForDate,
  createAdminSandboxSeed,
  formatLocalDateISO,
  loadCustomerBookingHistory,
  removeCustomerBookingFromHistory,
  saveCustomerBookingToHistory,
  toSlotKey,
  type CustomerBookingHistoryItem,
  type ReservationFormInput,
} from './utils/bookingLogic';
import { useTheme } from './hooks/useTheme';
import { auth, googleProvider } from './lib/firebase';
import {
  adminAddCustomSlot,
  adminBlockDate,
  adminDeleteBooking,
  adminEditBookingDetails,
  adminRemoveCustomSlot,
  adminUnblockDate,
  adminUpdateBookingStatus,
  checkIsUserAdmin,
  createAtomicReservation,
  subscribeAdminBookings,
  subscribeBlockedDates,
  subscribeCustomSlots,
  subscribePublicSlots,
} from './lib/firestoreService';
import { LoadingScreen } from './components/LoadingScreen';
import { Navbar, type ActiveRoute } from './components/Navbar';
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
import { AdminDashboard, applyLocalBookingEdit } from './components/AdminDashboard';
import { OfflineIndicator } from './components/PWAControls';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton';

export default function App() {
  const todayIso = useMemo(() => formatLocalDateISO(new Date()), []);
  const { theme, toggleTheme } = useTheme();

  const [activeRoute, setActiveRoute] = useState<ActiveRoute>('home');
  const [introFinished, setIntroFinished] = useState(false);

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

  // Firebase Auth & Admin state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminBookings, setAdminBookings] = useState<BookingRecord[]>([]);

  // Local Sandbox Preview state for unauthenticated Admin preview
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const initialSeed = useMemo(() => createAdminSandboxSeed(todayIso), [todayIso]);
  const [sandboxBookings, setSandboxBookings] = useState<BookingRecord[]>(initialSeed.bookings);
  const [sandboxBlockedDates, setSandboxBlockedDates] = useState<BlockedDateRecord[]>(
    initialSeed.blockedDates
  );
  const [sandboxCustomSlots, setSandboxCustomSlots] = useState<CustomSlotRecord[]>(
    initialSeed.customSlots
  );

  // Subscribe to Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      void checkIsUserAdmin(
        currentUser.uid,
        currentUser.email,
        currentUser.emailVerified
      ).then((allowed) => {
        setIsAdmin(allowed);
        if (allowed) {
          setIsPreviewMode(false);
        }
        setAuthReady(true);
      });
    });
    return unsub;
  }, []);

  // Subscribe to Public Schedule Collections (Real-time availability, zero PII)
  useEffect(() => {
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
  }, []);

  // Subscribe to Private Bookings ONLY when Auth is Ready AND User is Verified Admin
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setAdminBookings([]);
      return;
    }
    const unsub = subscribeAdminBookings((data) => {
      setAdminBookings(data);
    });
    return unsub;
  }, [authReady, isAdmin]);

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
    setActiveRoute('home');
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

    // 3. Forward to backend relay for Google Apps Script Spreadsheet & Admin WhatsApp (0895335648351)
    let statusMessage = 'Data berhasil disimpan dan admin telah diberitahu';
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

  // === Admin Handlers (Live Firestore vs Local Preview Sandbox) ===
  const handleAdminUpdateStatus = async (booking: BookingRecord, status: BookingStatus) => {
    if (isPreviewMode && !isAdmin) {
      setSandboxBookings((prev) =>
        prev.map((b) =>
          b.id === booking.id ? { ...b, status, updatedAtIso: new Date().toISOString() } : b
        )
      );
      return;
    }
    await adminUpdateBookingStatus(booking, status);
  };

  const handleAdminEditBooking = async (
    booking: BookingRecord,
    updates: { date: string; time: string; serviceId: ServiceId; notes: string }
  ) => {
    if (isPreviewMode && !isAdmin) {
      setSandboxBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? applyLocalBookingEdit(b, updates) : b))
      );
      return;
    }
    await adminEditBookingDetails(booking, updates);
  };

  const handleAdminDeleteBooking = async (booking: BookingRecord) => {
    if (isPreviewMode && !isAdmin) {
      setSandboxBookings((prev) => prev.filter((b) => b.id !== booking.id));
      return;
    }
    await adminDeleteBooking(booking);
  };

  const handleAdminAddCustomSlot = async (date: string, time: string) => {
    if (isPreviewMode && !isAdmin) {
      const slotKey = toSlotKey(date, time);
      setSandboxCustomSlots((prev) =>
        prev.some((s) => s.slotKey === slotKey) ? prev : [...prev, { slotKey, date, time }]
      );
      return;
    }
    await adminAddCustomSlot(date, time);
  };

  const handleAdminRemoveCustomSlot = async (slotKey: string) => {
    if (isPreviewMode && !isAdmin) {
      setSandboxCustomSlots((prev) => prev.filter((s) => s.slotKey !== slotKey));
      return;
    }
    await adminRemoveCustomSlot(slotKey);
  };

  const handleAdminBlockDate = async (date: string, reason: string) => {
    if (isPreviewMode && !isAdmin) {
      setSandboxBlockedDates((prev) => {
        const filtered = prev.filter((b) => b.date !== date);
        return [...filtered, { date, reason }].sort((a, b) => a.date.localeCompare(b.date));
      });
      return;
    }
    await adminBlockDate(date, reason);
  };

  const handleAdminUnblockDate = async (date: string) => {
    if (isPreviewMode && !isAdmin) {
      setSandboxBlockedDates((prev) => prev.filter((b) => b.date !== date));
      return;
    }
    await adminUnblockDate(date);
  };

  const handleSignInGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setIsPreviewMode(false);
  };

  return (
    <div className="min-h-screen bg-white text-[#05060A] dark:bg-black dark:text-white flex flex-col transition-colors duration-300">
      <LoadingScreen onComplete={() => setIntroFinished(true)} />

      <Navbar
        activeRoute={activeRoute}
        theme={theme}
        introFinished={introFinished}
        onToggleTheme={toggleTheme}
        onNavigateHome={scrollToSection}
      />

      {activeRoute === 'admin' ? (
        <AdminDashboard
          authReady={authReady}
          user={user}
          isAdmin={isAdmin}
          isPreviewMode={isPreviewMode}
          bookings={isAdmin ? adminBookings : sandboxBookings}
          blockedDates={isAdmin ? blockedDates : sandboxBlockedDates}
          customSlots={isAdmin ? customSlots : sandboxCustomSlots}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
          onEnablePreviewMode={() => setIsPreviewMode(true)}
          onExitPreviewMode={() => setIsPreviewMode(false)}
          onBackToSite={() => scrollToSection('beranda')}
          onUpdateStatus={handleAdminUpdateStatus}
          onEditBooking={handleAdminEditBooking}
          onDeleteBooking={handleAdminDeleteBooking}
          onAddCustomSlot={handleAdminAddCustomSlot}
          onRemoveCustomSlot={handleAdminRemoveCustomSlot}
          onBlockDate={handleAdminBlockDate}
          onUnblockDate={handleAdminUnblockDate}
        />
      ) : (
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
      )}

      <Footer
        onNavigateHome={scrollToSection}
        onOpenAdmin={() => {
          setActiveRoute('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <FloatingWhatsAppButton />
      <OfflineIndicator />
    </div>
  );
}
