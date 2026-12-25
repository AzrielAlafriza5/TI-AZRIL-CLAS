import type {
  AdminWrappedTitleId,
  WrappedSnapshotData,
  WrappedTitleId,
} from '../types/index.ts';

export interface WrappedMedalTierInfo {
  id: WrappedTitleId;
  /** Peringkat hierarki: 1 = paling atas (tertinggi), 7 = paling bawah (dasar) */
  tier: number;
  name: string;
  familiarName: string;
  familiarMeaning: string;
  shortCriteria: string;
  stampTopText: string;
  stampBottomText: string;
}

export interface AdminWrappedMedalTierInfo {
  id: AdminWrappedTitleId;
  /** Peringkat hierarki pengajar: 1 = paling atas (tertinggi), 5 = dasar */
  tier: number;
  name: string;
  familiarName: string;
  familiarMeaning: string;
  shortCriteria: string;
  stampTopText: string;
  stampBottomText: string;
}

/**
 * Daftar lengkap 7 medali gelar & urutan familiar hewan mahasiswa.
 * Nomor 1 berada di paling atas (pencapaian tertinggi) hingga nomor 7 (dasar).
 */
export const WRAPPED_MEDAL_TIERS_TOP_DOWN: WrappedMedalTierInfo[] = [
  {
    id: 'kilat_deadline',
    tier: 1,
    name: 'Sang Kilat Deadline',
    familiarName: 'Cheetah',
    familiarMeaning: 'Kecepatan & inisiatif',
    shortCriteria: 'Tercepat mengumpulkan tugas',
    stampTopText: 'SANG KILAT DEADLINE',
    stampBottomText: 'KECEPATAN & INISIATIF',
  },
  {
    id: 'arsitek_pengetahuan',
    tier: 2,
    name: 'Arsitek Pengetahuan',
    familiarName: 'Burung Hantu',
    familiarMeaning: 'Kecerdasan & kualitas',
    shortCriteria: 'Rata-rata nilai tertinggi',
    stampTopText: 'ARSITEK PENGETAHUAN',
    stampBottomText: 'KECERDASAN & KUALITAS',
  },
  {
    id: 'benteng_pantang_runtuh',
    tier: 3,
    name: 'Benteng Pantang Runtuh',
    familiarName: 'Badak',
    familiarMeaning: 'Ketangguhan & tekad',
    shortCriteria: 'Semua tugas tuntas walau menantang',
    stampTopText: 'BENTENG PANTANG RUNTUH',
    stampBottomText: 'KETANGGUHAN & TEKAD',
  },
  {
    id: 'penjaga_konsistensi',
    tier: 4,
    name: 'Penjaga Konsistensi',
    familiarName: 'Semut',
    familiarMeaning: 'Ketekunan & disiplin',
    shortCriteria: 'Persentase tepat waktu tertinggi',
    stampTopText: 'PENJAGA KONSISTENSI',
    stampBottomText: 'KETEKUNAN & DISIPLIN',
  },
  {
    id: 'penggerak_kolaborasi',
    tier: 5,
    name: 'Penggerak Kolaborasi',
    familiarName: 'Lumba-lumba',
    familiarMeaning: 'Kerja sama & diskusi',
    shortCriteria: 'Aktif berdiskusi & bertanya',
    stampTopText: 'PENGGERAK KOLABORASI',
    stampBottomText: 'KERJA SAMA & DISKUSI',
  },
  {
    id: 'ksatria_detik_terakhir',
    tier: 6,
    name: 'Ksatria Detik Terakhir',
    familiarName: 'Kukang',
    familiarMeaning: 'Santai tapi sampai',
    shortCriteria: 'Tuntas tepat waktu di dekat tenggat',
    stampTopText: 'KSATRIA DETIK TERAKHIR',
    stampBottomText: 'TENANG & TEPAT WAKTU',
  },
  {
    id: 'penjelajah_bertumbuh',
    tier: 7,
    name: 'Penjelajah yang Bertumbuh',
    familiarName: 'Penyu',
    familiarMeaning: 'Pelan tapi pasti',
    shortCriteria: 'Terus melangkah & bertumbuh',
    stampTopText: 'PENJELAJAH BERTUMBUH',
    stampBottomText: 'PELAN TAPI PASTI',
  },
];

/**
 * Urutan dari dasar (Penyu) ke puncak (Cheetah) bila dibutuhkan.
 */
export const WRAPPED_MEDAL_TIERS_ASC: WrappedMedalTierInfo[] = [
  ...WRAPPED_MEDAL_TIERS_TOP_DOWN,
].reverse();

/**
 * Daftar 5 medali gelar & familiar hewan KHUSUS ADMIN / PENGAJAR.
 * Sepenuhnya berbeda dari daftar medali dan hewan mahasiswa.
 * Nomor 1 berada di paling atas hingga nomor 5.
 */
export const ADMIN_WRAPPED_MEDAL_TIERS_TOP_DOWN: AdminWrappedMedalTierInfo[] = [
  {
    id: 'arsitek_kelas',
    tier: 1,
    name: 'Arsitek Ekosistem Kelas',
    familiarName: 'Rajawali',
    familiarMeaning: 'Visi jauh & kebijaksanaan merancang ruang belajar',
    shortCriteria: 'Merancang banyak tugas & materi terstruktur',
    stampTopText: 'ARSITEK EKOSISTEM KELAS',
    stampBottomText: 'VISI & KEPEMIMPINAN',
  },
  {
    id: 'penilai_berdedikasi',
    tier: 2,
    name: 'Penilai Berdedikasi',
    familiarName: 'Singa',
    familiarMeaning: 'Ketegasan adil & wibawa dalam mengapresiasi karya',
    shortCriteria: 'Persentase penilaian kiriman tugas tinggi',
    stampTopText: 'PENILAI BERDEDIKASI',
    stampBottomText: 'ADIL & TELITI',
  },
  {
    id: 'penggerak_semangat',
    tier: 3,
    name: 'Penggerak Semangat Kelas',
    familiarName: 'Kuda',
    familiarMeaning: 'Daya dorong & energi hangat menginspirasi kelas',
    shortCriteria: 'Aktif mengapresiasi diskusi & poin mahasiswa',
    stampTopText: 'PENGGERAK SEMANGAT',
    stampBottomText: 'ENERGI & INSPIRASI',
  },
  {
    id: 'penjaga_ritme',
    tier: 4,
    name: 'Penjaga Ritme Kehadiran',
    familiarName: 'Gajah',
    familiarMeaning: 'Keteguhan tenang & penopang budaya disiplin kelas',
    shortCriteria: 'Menjaga kehadiran & ritme pertemuan solid',
    stampTopText: 'PENJAGA RITME KELAS',
    stampBottomText: 'KOKOH & KONSISTEN',
  },
  {
    id: 'nakhoda_pembelajaran',
    tier: 5,
    name: 'Nakhoda Pembelajaran',
    familiarName: 'Paus',
    familiarMeaning: 'Samudra ilmu yang tenang, lapang & membimbing arah',
    shortCriteria: 'Mendampingi perjalanan tumbuh seluruh kelas',
    stampTopText: 'NAKHODA PEMBELAJARAN',
    stampBottomText: 'BIJAK & MEMBIMBING',
  },
];

function formatCallName(fullName: string): string {
  const cleaned = String(fullName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Teman';
  const tokens = cleaned.split(' ').filter(Boolean);
  // Skip common single-letter initials at the very front like "M." or "A."
  let chosen = tokens[0];
  if (tokens.length > 1 && chosen.replace(/\./g, '').length <= 2) {
    chosen = tokens[1];
  }
  const letters = chosen.replace(/^[^A-Za-zÀ-ÿ]+|[^A-Za-zÀ-ÿ]+$/g, '');
  if (!letters) return cleaned;
  return letters.charAt(0).toUpperCase() + letters.slice(1).toLowerCase();
}

/**
 * Merangkai do'a dan harapan baik yang personal dan menyentuh hati
 * berdasarkan nama mahasiswa, gelar/familiar, dan pencapaian aslinya.
 */
export function buildPersonalPrayerForSnapshot(snapshot: WrappedSnapshotData): string {
  const name = formatCallName(snapshot.student.fullName);
  const titleId = snapshot.semesterTitle?.id ?? 'penjelajah_bertumbuh';
  const attRate = snapshot.attendance.rate;
  const attTotal = snapshot.attendance.total;
  const compRate = snapshot.assignments.completionRate;
  const avgScore = snapshot.assignments.avgScore;
  const everTop5 = Boolean(snapshot.points.everTop5 && snapshot.points.bestRankEver);

  // Opening line tailored to the student's real milestone
  let journeyLine = '';
  if (everTop5 && snapshot.points.bestRankEver) {
    journeyLine = `${name}, terima kasih sudah berjuang hingga pernah menembus peringkat #${snapshot.points.bestRankEver} di ${snapshot.points.bestRankScopeLabel ?? 'leaderboard'}.`;
  } else if (attTotal > 0 && attRate >= 90 && compRate === 100) {
    journeyLine = `${name}, setiap langkah hadir (${attRate}%) dan semua tugas yang kamu tuntaskan adalah bukti tulus dari perjuanganmu.`;
  } else if (avgScore !== null && avgScore >= 85) {
    journeyLine = `${name}, dedikasimu menjaga kualitas belajar hingga rata-rata ${avgScore.toLocaleString('id-ID')} sungguh layak dibanggakan.`;
  } else if (snapshot.growth.bestStreak >= 7) {
    journeyLine = `${name}, kesetiaanmu kembali belajar hingga rekor ${snapshot.growth.bestStreak} hari beruntun adalah cahaya kecil yang terus tumbuh besar.`;
  } else if (snapshot.assignments.submitted > 0) {
    journeyLine = `${name}, di balik setiap tugas yang kamu kirimkan ada waktu, pikiran, dan doa baik yang mungkin tak selalu terlihat orang lain.`;
  } else {
    journeyLine = `${name}, kehadiranmu di kelas ${snapshot.student.className} saja sudah menjadi bagian berarti dari perjalanan indah semester ini.`;
  }

  // Heartfelt prayer body tailored to each familiar's spirit
  let wishLine = '';
  switch (titleId) {
    case 'kilat_deadline':
      wishLine =
        'Semoga Tuhan selalu memberimu kesehatan, ketenangan hati, dan keberkahan atas semangatmu yang tak suka menunda; semoga setiap langkah cepatmu selalu berujung pada masa depan yang lapang dan membanggakan orang-orang yang kamu sayangi.';
      break;
    case 'arsitek_pengetahuan':
      wishLine =
        'Semoga ilmu yang kamu tekuni hari ini menjadi cahaya yang menuntun langkahmu ke tempat terbaik, diberi kelancaran dalam setiap ujian hidup, hati yang tetap rendah hati, dan rezeki yang luas dari manfaat ilmunya.';
      break;
    case 'benteng_pantang_runtuh':
      wishLine =
        'Semoga setiap lelah dan malam berat yang pernah kamu lewati diganti dengan kebahagiaan yang berlipat; semoga hatimu selalu dikuatkan, langkahmu dimudahkan, dan semua mimpi yang kamu jaga satu per satu menjadi nyata.';
      break;
    case 'penjaga_konsistensi':
      wishLine =
        'Semoga ketekunan yang kamu rawat dengan sabar tumbuh menjadi pintu kesuksesan yang kokoh; semoga kamu senantiasa diberi tubuh yang sehat, pikiran yang jernih, dan keluarga yang selalu tersenyum bangga melihat perjalananmu.';
      break;
    case 'penggerak_kolaborasi':
      wishLine =
        'Semoga kebaikan dan energi hangat yang kamu bagikan kepada teman-teman kembali kepadamu dalam bentuk keberkahan berlipat; semoga di mana pun kamu melangkah, kamu selalu dikelilingi sahabat baik dan jalan yang penuh kemudahan.';
      break;
    case 'ksatria_detik_terakhir':
      wishLine =
        'Semoga di balik ketenanganmu selalu hadir kelapangan rezeki, kesehatan yang terjaga, dan hari-hari esok yang lebih damai; semoga setiap usaha tulusmu di waktu yang tepat selalu berbuah hasil terbaik yang tak pernah kamu duga.';
      break;
    case 'penjelajah_bertumbuh':
    default:
      wishLine =
        'Semoga kamu tidak pernah meragukan nilai dirimu sendiri—bunga pun mekar di waktunya sendiri; semoga Tuhan selalu menjagamu dalam kesehatan, menguatkan hatimu saat ragu, dan mempertemukanmu dengan kesempatan terbaik di semester mendatang.';
      break;
  }

  return `${journeyLine} ${wishLine} Aamiin.`;
}

export function resolvePersonalPrayer(snapshot: WrappedSnapshotData): string {
  const saved = snapshot.personalPrayer?.trim();
  if (saved) return saved;
  return buildPersonalPrayerForSnapshot(snapshot);
}
