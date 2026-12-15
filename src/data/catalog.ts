export type ServiceId =
  | 'haircut'
  | 'delivery-haircut'
  | 'haircut-wash'
  | 'haircut-styling'
  | 'haircut-beard'
  | 'premium-package';

export interface BarberService {
  id: ServiceId;
  name: string;
  subtitle?: string;
  price: number;
  durationMinutes: number;
  description: string;
  includes: string[];
  featured?: boolean;
  setmoreOrigin?: boolean;
}

export type BookingStatus = 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled';

export interface BookingRecord {
  id: string;
  bookingCode: string;
  fullName: string;
  whatsapp: string;
  instagram: string;
  serviceId: ServiceId;
  serviceName: string;
  price: number;
  durationMinutes: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  slotKey: string; // YYYY-MM-DD_HH-MM
  notes: string;
  status: BookingStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PublicSlotRecord {
  slotKey: string;
  date: string;
  time: string;
  status: 'booked' | 'blocked';
  bookingId?: string;
  serviceId?: string;
}

export interface BlockedDateRecord {
  date: string;
  reason: string;
}

export interface CustomSlotRecord {
  slotKey: string;
  date: string;
  time: string;
}

export const BARBER_PROFILE = {
  brandName: 'SAANBI BARBER RESERVATION',
  shortBrand: 'SAANBI',
  barberName: 'SAANBI',
  fullName: 'Isranbi Takdir',
  handle: '@saannbi',
  instagramUrl: 'https://instagram.com/saannbi/',
  legacySetmoreUrl: 'https://sanbi.setmore.com/',
  whatsappNumber: '62895335648351',
  adminWhatsappLocal: '0895335648351',
  displayPhone: '0895-3356-48351',
  directPhone: '+62 899 6777 780',
  tagline: 'Precision Cuts. Effortless Booking.',
  specialization: 'Skin Fade, Executive Taper, Burst Mullet, Textured Scissor Cut & Private Delivery Haircut',
  experience: '7+ Tahun · Educator & Speaker Barber Rumble International Workshop',
  location: 'Makassar, Sulawesi Selatan',
  operatingHours: 'Senin – Minggu · 10:00 – 20:00 WITA',
  shortHours: '10:00 – 20:00 WITA',
  followersCount: '6.490+',
  postsCount: '352',
  totalClients: '1.800+',
  averageRating: '4.9',
  totalReviews: 428,
  coordinates: {
    lat: -5.147665,
    lng: 119.432732,
  },
  googleMapsDirectionsUrl: 'https://www.google.com/maps/search/?api=1&query=Makassar+Sulawesi+Selatan+Indonesia',
  heroImage: '/src/assets/images/saanbi_portrait_cobalt_1797325861019.jpg',
  cleanPortraitImage: '/src/assets/images/saanbi_portrait_clean_1797325854724.jpg',
  cutoutImage: '/src/assets/images/saanbi_portrait_cutout.png',
};

export const DEFAULT_HOURLY_SLOTS: string[] = [
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
];

export const BARBER_SERVICES: BarberService[] = [
  {
    id: 'haircut',
    name: 'Haircut Special by @saannbi',
    subtitle: 'Personal Precision Cut',
    price: 75000,
    durationMinutes: 45,
    description: 'Layanan signature personal bersama Kapster SAANBI untuk potongan presisi dan proporsional setiap hari.',
    includes: [
      'Konsultasi gaya rambut & proporsi kepala',
      'Precision scissor & clipper fade cut',
      'Detail garis hairline & tengkuk razor',
      'Finishing hair tonic & rapid blow-dry',
      'Jadwal privat real-time khusus 1-on-1',
    ],
    featured: true,
    setmoreOrigin: true,
  },
  {
    id: 'delivery-haircut',
    name: 'Delivery Haircut',
    subtitle: 'Home Service Makassar',
    price: 300000,
    durationMinutes: 90,
    description: 'Sesi potong rambut VIP langsung di rumah, hotel, atau kantor Anda bersama Isranbi Takdir.',
    includes: [
      'Kunjungan privat ke lokasi area Makassar',
      'Peralatan barber profesional & steril lengkap',
      'Full consultation & precision signature cut',
      'Hair styling matte clay / pomade premium',
      'Prioritas jadwal fleksibel hingga 90 menit',
    ],
    setmoreOrigin: true,
  },
  {
    id: 'haircut-wash',
    name: 'Haircut + Wash',
    subtitle: 'Cut & Scalp Refresh',
    price: 95000,
    durationMinutes: 50,
    description: 'Potongan presisi dilanjutkan keramas menyegarkan dengan pijat kulit kepala ringan.',
    includes: [
      'Konsultasi bentuk kepala & arah tumbuh',
      'Precision haircut oleh @saannbi',
      'Keramas menyeluruh & pijat kulit kepala',
      'Aplikasi hair tonic penyegar kulit kepala',
      'Pengeringan blow-dry rapi siap beraktivitas',
    ],
  },
  {
    id: 'haircut-styling',
    name: 'Haircut + Styling',
    subtitle: 'Texture & Blow-Dry',
    price: 110000,
    durationMinutes: 60,
    description: 'Potongan terukur dengan blow-dry tekstur terarah dan produk styling premium.',
    includes: [
      'Konsultasi gaya editorial & harian',
      'Precision scissor & point-cut texturizing',
      'Directional blow-dry membentuk volume',
      'Matte clay atau water-based pomade premium',
      'Tips perawatan & styling mandiri 2 menit',
    ],
  },
  {
    id: 'haircut-beard',
    name: 'Haircut + Beard',
    subtitle: 'Cut & Beard Sculpting',
    price: 125000,
    durationMinutes: 60,
    description: 'Perpaduan potongan rambut presisi dan perapian jenggot simetris dengan handuk hangat.',
    includes: [
      'Konsultasi proporsi rambut & rahang',
      'Precision fade / taper haircut lengkap',
      'Beard sculpting & garis pipi razor presisi',
      'Ritual handuk hangat (warm towel) relaksasi',
      'Finishing beard oil & hairline detailing',
    ],
  },
  {
    id: 'premium-package',
    name: 'Premium Package',
    subtitle: 'Complete Grooming Ritual',
    price: 165000,
    durationMinutes: 75,
    description: 'Pengalaman grooming terlengkap bersama Kapster SAANBI untuk tampilan maksimal tanpa kompromi.',
    includes: [
      'Full consultation & precision signature cut',
      'Invigorating hair wash & pijat kulit kepala',
      'Relaxing hot towel ritual & face refresh',
      'Beard trim sculpting & razor detailing',
      'Signature blow-dry & premium product finish',
    ],
  },
];

export function getServiceById(id: string): BarberService {
  return BARBER_SERVICES.find((s) => s.id === id) ?? BARBER_SERVICES[0];
}
