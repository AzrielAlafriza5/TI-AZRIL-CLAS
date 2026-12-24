import type { WrappedTitleId } from '../src/types/index.ts';

export interface WrappedTitleConfigEntry {
  id: WrappedTitleId;
  name: string;
  familiarName: string;
  familiarMeaning: string;
  stampTopText: string;
  stampBottomText: string;
  encouragement: string;
}

/**
 * Konfigurasi tunggal ambang batas (thresholds) dan metadata 7 gelar Wrapped semester.
 * Ubah angka di objek ini untuk menyesuaikan sensitivitas penentuan gelar.
 */
export const WRAPPED_TITLE_THRESHOLDS = {
  /** 1. Sang Kilat Deadline — rata-rata paling cepat mengumpulkan tugas */
  kilat_deadline: {
    minSubmissions: 2,
    /** Maksimal rata-rata jam sejak tugas dibuat hingga dikumpulkan */
    maxAvgHoursFromPublish: 24,
    /** Atau minimal rata-rata jam sebelum deadline */
    minAvgHoursBeforeDeadline: 48,
  },

  /** 2. Arsitek Pengetahuan — rata-rata nilai tertinggi */
  arsitek_pengetahuan: {
    minGradedSubmissions: 2,
    minAvgScore: 85,
  },

  /** 3. Benteng Pantang Runtuh — tetap menuntaskan semua tugas meski sempat terlambat/nilai rendah */
  benteng_pantang_runtuh: {
    minTotalAssigned: 2,
    requiredCompletionRate: 100,
    /** Batas nilai yang dianggap rendah / sempat menantang */
    lowScoreThreshold: 75,
    minSetbacksOvercome: 1,
  },

  /** 4. Penjaga Konsistensi — persentase tepat waktu tertinggi */
  penjaga_konsistensi: {
    minSubmissions: 2,
    minOnTimeRate: 90,
  },

  /** 5. Penggerak Kolaborasi — paling aktif berdiskusi / bertanya / kerja kelompok */
  penggerak_kolaborasi: {
    minCollabEvents: 1,
    minCollabPoints: 5,
  },

  /** 6. Ksatria Detik Terakhir — sering mengumpulkan mendekati deadline tapi tetap tepat waktu */
  ksatria_detik_terakhir: {
    minSubmissions: 1,
    /** Rentang jam sebelum deadline yang dihitung "mendekati deadline" (tetap tepat waktu) */
    nearDeadlineWindowHours: 24,
    minNearDeadlineOnTimeCount: 1,
    /** Proporsi minimal pengumpulan tepat waktu yang berada di jendela dekat deadline (0..1) */
    minNearDeadlineShare: 0.5,
  },
} as const;

export const WRAPPED_TITLE_CATALOG: Record<WrappedTitleId, WrappedTitleConfigEntry> = {
  kilat_deadline: {
    id: 'kilat_deadline',
    name: 'Sang Kilat Deadline',
    familiarName: 'Cheetah',
    familiarMeaning: 'Kecepatan & ketangguhan memulai lebih awal',
    stampTopText: 'SANG KILAT DEADLINE',
    stampBottomText: 'KECEPATAN & INISIATIF',
    encouragement:
      'Pertahankan refleks cepat dan manajemen waktumu semester depan—energi ini akan membawamu jauh melampaui target.',
  },
  arsitek_pengetahuan: {
    id: 'arsitek_pengetahuan',
    name: 'Arsitek Pengetahuan',
    familiarName: 'Burung Hantu',
    familiarMeaning: 'Kecerdasan & kedalaman berpikir',
    stampTopText: 'ARSITEK PENGETAHUAN',
    stampBottomText: 'KECERDASAN & KUALITAS',
    encouragement:
      'Terus pelihara rasa ingin tahu dan standar karyamu semester depan; ilmu yang kamu bangun hari ini adalah fondasi masa depanmu.',
  },
  benteng_pantang_runtuh: {
    id: 'benteng_pantang_runtuh',
    name: 'Benteng Pantang Runtuh',
    familiarName: 'Badak',
    familiarMeaning: 'Ketangguhan & daya juang tanpa menyerah',
    stampTopText: 'BENTENG PANTANG RUNTUH',
    stampBottomText: 'KETANGGUHAN & TEKAD',
    encouragement:
      'Keteguhanmu menyelesaikan setiap rintangan adalah kekuatan langka—bawa semangat pantang menyerah yang sama ke semester berikutnya!',
  },
  penjaga_konsistensi: {
    id: 'penjaga_konsistensi',
    name: 'Penjaga Konsistensi',
    familiarName: 'Semut',
    familiarMeaning: 'Ketekunan & disiplin langkah demi langkah',
    stampTopText: 'PENJAGA KONSISTENSI',
    stampBottomText: 'KETEKUNAN & DISIPLIN',
    encouragement:
      'Disiplin kecil yang kamu jaga setiap minggu adalah rahasia hasil besar—terus lanjutkan ritme mantap ini di semester depan.',
  },
  penggerak_kolaborasi: {
    id: 'penggerak_kolaborasi',
    name: 'Penggerak Kolaborasi',
    familiarName: 'Lumba-lumba',
    familiarMeaning: 'Kerja sama & energi positif dalam diskusi',
    stampTopText: 'PENGGERAK KOLABORASI',
    stampBottomText: 'KERJA SAMA & DISKUSI',
    encouragement:
      'Suaramu membuat ruang kelas terasa lebih hidup—terus bagikan gagasan dan semangat kolaborasi itu di semester yang akan datang.',
  },
  ksatria_detik_terakhir: {
    id: 'ksatria_detik_terakhir',
    name: 'Ksatria Detik Terakhir',
    familiarName: 'Kukang',
    familiarMeaning: 'Santai namun selalu sampai tepat waktu',
    stampTopText: 'KSATRIA DETIK TERAKHIR',
    stampBottomText: 'TENANG & TEPAT WAKTU',
    encouragement:
      'Kamu selalu tahu cara menuntaskan tugas saat genting—semester depan, memberi ruang sedikit lebih awal akan membuat perjalananmu makin tenang!',
  },
  penjelajah_bertumbuh: {
    id: 'penjelajah_bertumbuh',
    name: 'Penjelajah yang Bertumbuh',
    familiarName: 'Penyu',
    familiarMeaning: 'Pelan tapi pasti menuju versi terbaik',
    stampTopText: 'PENJELAJAH BERTUMBUH',
    stampBottomText: 'PELAN TAPI PASTI',
    encouragement:
      'Setiap langkah kecil tetap membawamu maju—terus eksplorasi dan nikmati proses belajarmu di semester berikutnya!',
  },
};

export const WRAPPED_TITLE_ORDER: WrappedTitleId[] = [
  'kilat_deadline',
  'arsitek_pengetahuan',
  'benteng_pantang_runtuh',
  'penjaga_konsistensi',
  'penggerak_kolaborasi',
  'ksatria_detik_terakhir',
  'penjelajah_bertumbuh',
];
