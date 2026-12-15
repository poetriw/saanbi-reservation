import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  getServiceById,
  type BlockedDateRecord,
  type BookingRecord,
  type BookingStatus,
  type CustomSlotRecord,
  type PublicSlotRecord,
  type ServiceId,
} from '../data/catalog';
import {
  generateBookingCode,
  normalizeWhatsapp,
  sanitizeInstagram,
  toSlotKey,
  type ReservationFormInput,
} from '../utils/bookingLogic';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

export async function checkIsUserAdmin(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (!emailVerified) return false;
  if (email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    return adminSnap.exists() && adminSnap.data()?.role === 'admin';
  } catch {
    return false;
  }
}

export function subscribePublicSlots(
  onData: (slots: PublicSlotRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'public_slots';
  const q = query(collection(db, path), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: PublicSlotRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          slotKey: d.id,
          date: String(data.date ?? ''),
          time: String(data.time ?? ''),
          status: data.status === 'blocked' ? 'blocked' : 'booked',
          bookingId: typeof data.bookingId === 'string' ? data.bookingId : undefined,
          serviceId: typeof data.serviceId === 'string' ? data.serviceId : undefined,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeBlockedDates(
  onData: (dates: BlockedDateRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'blocked_dates';
  const q = query(collection(db, path), limit(120));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: BlockedDateRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            date: String(data.date ?? d.id),
            reason: String(data.reason ?? 'Jadwal tidak tersedia'),
          };
        })
        .sort((a, b) => a.date.localeCompare(b.date));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeCustomSlots(
  onData: (slots: CustomSlotRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'custom_slots';
  const q = query(collection(db, path), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CustomSlotRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            slotKey: d.id,
            date: String(data.date ?? ''),
            time: String(data.time ?? ''),
          };
        })
        .sort((a, b) => a.slotKey.localeCompare(b.slotKey));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeAdminBookings(
  onData: (bookings: BookingRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'bookings';
  const q = query(collection(db, path), orderBy('date', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: BookingRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          bookingCode: String(data.bookingCode ?? ''),
          fullName: String(data.fullName ?? ''),
          whatsapp: String(data.whatsapp ?? ''),
          instagram: String(data.instagram ?? ''),
          serviceId: (data.serviceId as ServiceId) ?? 'haircut',
          serviceName: String(data.serviceName ?? 'Haircut'),
          price: Number(data.price ?? 75000),
          durationMinutes: Number(data.durationMinutes ?? 45),
          date: String(data.date ?? ''),
          time: String(data.time ?? ''),
          slotKey: String(data.slotKey ?? ''),
          notes: String(data.notes ?? ''),
          status: (data.status as BookingStatus) ?? 'Pending',
          createdAtIso: timestampToIso(data.createdAt),
          updatedAtIso: timestampToIso(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function createAtomicReservation(
  input: ReservationFormInput
): Promise<BookingRecord> {
  const service = getServiceById(input.serviceId);
  const slotKey = toSlotKey(input.date, input.time);
  const bookingCode = generateBookingCode(input.date);
  const bookingId = `bkg_${slotKey}_${bookingCode.slice(-4).toLowerCase()}`;

  const fullName = input.fullName.trim().slice(0, 80);
  const whatsapp = normalizeWhatsapp(input.whatsapp);
  const instagram = sanitizeInstagram(input.instagram);
  const notes = input.notes.trim().slice(0, 300);

  const batch = writeBatch(db);
  const bookingRef = doc(db, 'bookings', bookingId);
  const slotRef = doc(db, 'public_slots', slotKey);

  batch.set(bookingRef, {
    bookingCode,
    fullName,
    whatsapp,
    instagram,
    serviceId: service.id,
    serviceName: service.name,
    price: service.price,
    durationMinutes: service.durationMinutes,
    date: input.date,
    time: input.time,
    slotKey,
    notes,
    status: 'Pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(slotRef, {
    date: input.date,
    time: input.time,
    status: 'booked',
    bookingId,
    serviceId: service.id,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    id: bookingId,
    bookingCode,
    fullName,
    whatsapp,
    instagram,
    serviceId: service.id,
    serviceName: service.name,
    price: service.price,
    durationMinutes: service.durationMinutes,
    date: input.date,
    time: input.time,
    slotKey,
    notes,
    status: 'Pending',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export async function adminUpdateBookingStatus(
  booking: BookingRecord,
  newStatus: BookingStatus
): Promise<void> {
  const bookingRef = doc(db, 'bookings', booking.id);
  const slotRef = doc(db, 'public_slots', booking.slotKey);

  try {
    const batch = writeBatch(db);
    batch.update(bookingRef, {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });

    // If cancelled, release the public slot so another customer can reserve it
    if (newStatus === 'Cancelled') {
      batch.delete(slotRef);
    } else if (booking.status === 'Cancelled') {
      batch.set(slotRef, {
        date: booking.date,
        time: booking.time,
        status: 'booked',
        bookingId: booking.id,
        serviceId: booking.serviceId,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function adminEditBookingDetails(
  booking: BookingRecord,
  updates: {
    date: string;
    time: string;
    serviceId: ServiceId;
    notes: string;
  }
): Promise<void> {
  const service = getServiceById(updates.serviceId);
  const newSlotKey = toSlotKey(updates.date, updates.time);
  const bookingRef = doc(db, 'bookings', booking.id);
  const oldSlotRef = doc(db, 'public_slots', booking.slotKey);
  const newSlotRef = doc(db, 'public_slots', newSlotKey);

  try {
    const batch = writeBatch(db);
    batch.update(bookingRef, {
      date: updates.date,
      time: updates.time,
      slotKey: newSlotKey,
      serviceId: service.id,
      serviceName: service.name,
      price: service.price,
      durationMinutes: service.durationMinutes,
      notes: updates.notes.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });

    if (booking.status !== 'Cancelled') {
      if (booking.slotKey !== newSlotKey) {
        batch.delete(oldSlotRef);
      }
      batch.set(newSlotRef, {
        date: updates.date,
        time: updates.time,
        status: 'booked',
        bookingId: booking.id,
        serviceId: service.id,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function adminDeleteBooking(booking: BookingRecord): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'bookings', booking.id));
    batch.delete(doc(db, 'public_slots', booking.slotKey));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bookings/${booking.id}`);
  }
}

export async function adminAddCustomSlot(date: string, time: string): Promise<void> {
  const slotKey = toSlotKey(date, time);
  const path = `custom_slots/${slotKey}`;
  try {
    await setDoc(doc(db, 'custom_slots', slotKey), {
      date,
      time,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminRemoveCustomSlot(slotKey: string): Promise<void> {
  const path = `custom_slots/${slotKey}`;
  try {
    await deleteDoc(doc(db, 'custom_slots', slotKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminBlockDate(date: string, reason: string): Promise<void> {
  const path = `blocked_dates/${date}`;
  try {
    await setDoc(doc(db, 'blocked_dates', date), {
      date,
      reason: reason.trim().slice(0, 120) || 'Jadwal libur barber',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUnblockDate(date: string): Promise<void> {
  const path = `blocked_dates/${date}`;
  try {
    await deleteDoc(doc(db, 'blocked_dates', date));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminToggleSlotBlock(date: string, time: string, currentlyBlocked: boolean): Promise<void> {
  const slotKey = toSlotKey(date, time);
  const path = `public_slots/${slotKey}`;
  try {
    if (currentlyBlocked) {
      await deleteDoc(doc(db, 'public_slots', slotKey));
    } else {
      await setDoc(doc(db, 'public_slots', slotKey), {
        date,
        time,
        status: 'blocked',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminUpdateBookingNoteOnly(bookingId: string, notes: string): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      notes: notes.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
