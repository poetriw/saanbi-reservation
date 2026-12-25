export type ServiceId = string;

export type ServiceTier = 'primary' | 'combo';

export interface BarberService {
  id: ServiceId;
  name: string;
  subtitle?: string;
  price: number;
  durationMinutes: number;
  description: string;
  includes: string[];
  tier?: ServiceTier;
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
  barberName: 'SANBI',
  fullName: 'Sanbi Takdir',
  roleTitle: 'Barberpreneur – Founder Sahe',
  handle: '@saannbi',
  instagramUrl: 'https://instagram.com/saannbi/',
  legacySetmoreUrl: 'https://sanbi.setmore.com/',
  whatsappNumber: '6289653392237',
  adminWhatsappLocal: '089653392237',
  displayPhone: '0896-5339-2237',
  tagline: 'Precision Cuts. Effortless Booking.',
  specialization: 'Skin Fade, Executive Taper, Burst Mullet, Textured Scissor Cut & Private Home Service',
  experience: '13+ Tahun · Barberpreneur, Founder Sahe & Penggerak Industri Grooming',
  experienceYearsLabel: '13+ Thn',
  bioIntro:
    'Memiliki pengalaman lebih dari 13 tahun di industri barbering, dengan perjalanan karier yang berkembang dari seorang barber hingga menjadi entrepreneur dan penggerak bisnis di industri grooming dan lifestyle.',
  bioBusiness:
    'Memiliki pengalaman dalam pengembangan bisnis barbershop, manajemen operasional, edukasi bisnis, serta membangun jaringan kemitraan barbershop.',
  achievements: [
    'Juara 1 Wood Competition Barber Battle 2017.',
    'Penyelenggara Finleys Barbershop & Barber Battle Vol. 1 (2022).',
    'Mengembangkan 7 cabang mitra barbershop dalam satu tahun (2024).',
    'Manager CV 88 Utama.',
    'Educator Internal Workshop dengan materi Peluang Bisnis Barbershop (2025).',
    'Penasehat Utama Bukawa Group.',
    'Mengikuti pelatihan dan pengembangan teknik barbering bersama mentor internasional.',
    'Founder Sahe (2026).',
    'Antusias Asia Tour (2026).',
  ],
  visionParagraphs: [
    'Berbekal pengalaman lebih dari satu dekade, Sanbi memiliki visi untuk mendorong industri barbering agar tidak hanya berkembang dari sisi keterampilan, tetapi juga dari sisi bisnis, manajemen, edukasi, dan ekosistem industri.',
    'Baginya, barbering bukan sekadar profesi, melainkan sebuah industri yang memiliki peluang besar untuk menciptakan pengusaha, membuka lapangan pekerjaan, dan melahirkan generasi yang mandiri.',
  ],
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
    id: 'haircut-wash',
    name: 'Haircut + Wash',
    subtitle: 'Cut & Scalp Refresh',
    price: 95000,
    durationMinutes: 50,
    tier: 'primary',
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
    name: 'Haircut + Wash + Styling',
    subtitle: 'Cut, Wash & Signature Styling',
    price: 165000,
    durationMinutes: 60,
    tier: 'primary',
    description: 'Potongan presisi, keramas menyegarkan, blow-dry tekstur terarah, dan styling produk premium.',
    includes: [
      'Konsultasi gaya editorial & arah tumbuh rambut',
      'Precision scissor & fade haircut oleh @saannbi',
      'Keramas menyeluruh & pijat kulit kepala',
      'Directional blow-dry membentuk volume & tekstur',
      'Matte clay atau water-based pomade premium',
    ],
  },
  {
    id: 'delivery-haircut',
    name: 'Home Service',
    subtitle: 'Delivery Haircut Makassar',
    price: 500000,
    durationMinutes: 90,
    tier: 'primary',
    description: 'Sesi potong rambut VIP langsung di rumah, hotel, atau kantor Anda bersama Sanbi Takdir.',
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
    id: 'haircut-beard',
    name: 'Haircut + Beard',
    subtitle: 'Cut & Beard Sculpting',
    price: 125000,
    durationMinutes: 60,
    tier: 'combo',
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
    tier: 'combo',
    description: 'Pengalaman grooming terlengkap bersama Kapster SANBI untuk tampilan maksimal tanpa kompromi.',
    includes: [
      'Full consultation & precision signature cut',
      'Invigorating hair wash & pijat kulit kepala',
      'Relaxing hot towel ritual & face refresh',
      'Beard trim sculpting & razor detailing',
      'Signature blow-dry & premium product finish',
    ],
  },
];

export function getServiceById(id: string, services: BarberService[] = BARBER_SERVICES): BarberService {
  const list = services.length > 0 ? services : BARBER_SERVICES;
  return list.find((s) => s.id === id) ?? list[0];
}
