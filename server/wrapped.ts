import type { DatabaseSync } from 'node:sqlite';
import { db } from './db.ts';
import { getSystemSettings } from './auth.ts';
import {
  WRAPPED_TITLE_CATALOG,
  WRAPPED_TITLE_THRESHOLDS,
} from './wrapped-titles.config.ts';
import type { WrappedSemesterTitle, WrappedTitleId } from '../src/types/index.ts';
import { buildPersonalPrayerForSnapshot } from '../src/lib/wrappedMedals.ts';

export interface WrappedHonor {
  id: string;
  title: string;
  description: string;
  metric: string;
}

export interface WrappedSnapshotData {
  editionTitle: string;
  periodLabel: string;
  adminMessage: string;
  publishedByName: string;
  publishedAt: string;
  student: {
    id: string;
    nim: string;
    fullName: string;
    className: string;
    studyProgramName: string;
    status: string;
  };
  attendance: {
    hadir: number;
    izin: number;
    sakit: number;
    alpha: number;
    total: number;
    rate: number;
    bestMeetingStreak: number;
    headline: string;
    message: string;
  };
  assignments: {
    totalAssigned: number;
    submitted: number;
    onTime: number;
    graded: number;
    completionRate: number;
    avgScore: number | null;
    bestScore: number | null;
    bestAssignmentTitle: string | null;
    headline: string;
    message: string;
  };
  points: {
    totalPoints: number;
    fromAttendance: number;
    fromAssignments: number;
    fromActivity: number;
    fromBonus: number;
    topSourceLabel: string;
    classRank: number;
    classTotal: number;
    programRank: number;
    programTotal: number;
    everTop5?: boolean;
    bestRankEver?: number | null;
    bestRankTotal?: number | null;
    bestRankScopeLabel?: string | null;
    bestRankDate?: string | null;
    bestRankIsCurrent?: boolean;
    headline: string;
    message: string;
  };
  growth: {
    totalExp: number;
    currentLevel: number;
    levelTitle: string;
    currentStreak: number;
    bestStreak: number;
    totalLoginDays: number;
    achievementsCount: number;
    achievements: string[];
    materialsCompleted: number;
    materialsTotal: number;
    materialsPercent: number;
    headline: string;
    message: string;
  };
  honors: WrappedHonor[];
  closingQuote: string;
  personalPrayer?: string;
  semesterTitle?: WrappedSemesterTitle;
}

interface StudentTitleMetrics {
  studentId: string;
  totalAssigned: number;
  submittedCount: number;
  onTimeCount: number;
  onTimeRate: number;
  gradedCount: number;
  avgScore: number | null;
  avgHoursFromPublish: number | null;
  avgHoursBeforeDeadline: number | null;
  completionRate: number;
  setbacksCount: number;
  recoveredCount: number;
  lateCount: number;
  lowScoreCount: number;
  collabEvents: number;
  collabPoints: number;
  nearDeadlineOnTimeCount: number;
  nearDeadlineShare: number;
  avgNearDeadlineHours: number | null;
}

function parseTimestampMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const normalized =
    trimmed.includes(' ') && !trimmed.includes('T') ? trimmed.replace(' ', 'T') : trimmed;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

function formatDurationHours(hours: number): string {
  const safe = Math.max(0, hours);
  if (safe < 1) {
    const mins = Math.max(1, Math.round(safe * 60));
    return `${mins} menit`;
  }
  if (safe < 48) {
    const r = roundOne(safe);
    return `${Number.isInteger(r) ? r : r.toLocaleString('id-ID')} jam`;
  }
  const days = roundOne(safe / 24);
  return `${Number.isInteger(days) ? days : days.toLocaleString('id-ID')} hari`;
}

function collectStudentTitleMetrics(
  targetDb: DatabaseSync,
  studentId: string
): StudentTitleMetrics | null {
  const student = targetDb
    .prepare(`SELECT id, class_id FROM students WHERE id = ?`)
    .get(studentId) as { id: string; class_id: string } | undefined;
  if (!student) return null;

  const assignedRow = targetDb
    .prepare(`
      SELECT COUNT(DISTINCT a.id) AS total
      FROM assignments a
      JOIN assignment_targets at ON at.assignment_id = a.id
      WHERE at.class_id = ?
    `)
    .get(student.class_id) as { total: number } | undefined;
  const totalAssigned = Number(assignedRow?.total ?? 0);

  const subRows = targetDb
    .prepare(`
      SELECT sub.status, sub.score, sub.submitted_at,
             a.deadline AS assignment_deadline, a.created_at AS assignment_created_at
      FROM submissions sub
      JOIN assignments a ON a.id = sub.assignment_id
      JOIN assignment_targets at ON at.assignment_id = a.id AND at.class_id = ?
      WHERE sub.student_id = ?
      ORDER BY sub.submitted_at ASC
    `)
    .all(student.class_id, studentId) as Array<{
    status: string;
    score: number | null;
    submitted_at: string;
    assignment_deadline: string | null;
    assignment_created_at: string | null;
  }>;

  const submittedCount = subRows.length;
  const completionRate =
    totalAssigned > 0 ? Math.min(100, Math.round((submittedCount / totalAssigned) * 100)) : 0;

  let onTimeCount = 0;
  let gradedCount = 0;
  let scoreSum = 0;
  const hoursFromPublishList: number[] = [];
  const hoursBeforeDeadlineList: number[] = [];
  const nearDeadlineHoursList: number[] = [];
  let lateCount = 0;
  let lowScoreCount = 0;
  let setbacksCount = 0;
  let recoveredCount = 0;
  let sawSetback = false;

  const lowScoreThreshold = WRAPPED_TITLE_THRESHOLDS.benteng_pantang_runtuh.lowScoreThreshold;
  const nearWindow = WRAPPED_TITLE_THRESHOLDS.ksatria_detik_terakhir.nearDeadlineWindowHours;

  for (const row of subRows) {
    const subMs = parseTimestampMs(row.submitted_at);
    const createdMs = parseTimestampMs(row.assignment_created_at);
    const deadlineMs = parseTimestampMs(row.assignment_deadline);

    const hoursBefore =
      subMs !== null && deadlineMs !== null ? (deadlineMs - subMs) / 3600000 : null;
    const hoursFromPublish =
      subMs !== null && createdMs !== null && subMs >= createdMs
        ? (subMs - createdMs) / 3600000
        : null;

    if (hoursFromPublish !== null) hoursFromPublishList.push(hoursFromPublish);
    if (hoursBefore !== null) hoursBeforeDeadlineList.push(hoursBefore);

    const isLate = row.status === 'late' || (hoursBefore !== null && hoursBefore < 0);
    const isOnTime = !isLate;
    if (isOnTime) onTimeCount++;
    if (isLate) lateCount++;

    if (isOnTime && hoursBefore !== null && hoursBefore >= 0 && hoursBefore <= nearWindow) {
      nearDeadlineHoursList.push(hoursBefore);
    }

    let isLowScore = false;
    if (row.score !== null && row.score !== undefined && Number.isFinite(Number(row.score))) {
      const numericScore = Number(row.score);
      gradedCount++;
      scoreSum += numericScore;
      if (numericScore < lowScoreThreshold) {
        isLowScore = true;
        lowScoreCount++;
      }
    }

    if (sawSetback) {
      recoveredCount++;
    }
    if (isLate || isLowScore) {
      setbacksCount++;
      sawSetback = true;
    }
  }

  const onTimeRate = submittedCount > 0 ? roundOne((onTimeCount / submittedCount) * 100) : 0;
  const avgScore = gradedCount > 0 ? roundOne(scoreSum / gradedCount) : null;
  const avgHoursFromPublish =
    hoursFromPublishList.length > 0
      ? roundOne(hoursFromPublishList.reduce((a, b) => a + b, 0) / hoursFromPublishList.length)
      : null;
  const avgHoursBeforeDeadline =
    hoursBeforeDeadlineList.length > 0
      ? roundOne(
          hoursBeforeDeadlineList.reduce((a, b) => a + b, 0) / hoursBeforeDeadlineList.length
        )
      : null;

  const nearDeadlineOnTimeCount = nearDeadlineHoursList.length;
  const nearDeadlineShare = onTimeCount > 0 ? nearDeadlineOnTimeCount / onTimeCount : 0;
  const avgNearDeadlineHours =
    nearDeadlineOnTimeCount > 0
      ? roundOne(nearDeadlineHoursList.reduce((a, b) => a + b, 0) / nearDeadlineOnTimeCount)
      : null;

  const collabRow = targetDb
    .prepare(`
      SELECT COUNT(*) AS events, COALESCE(SUM(amount), 0) AS points
      FROM point_transactions
      WHERE student_id = ?
        AND source IN ('discussion', 'question', 'critical_question')
        AND amount > 0
    `)
    .get(studentId) as { events: number; points: number } | undefined;

  return {
    studentId,
    totalAssigned,
    submittedCount,
    onTimeCount,
    onTimeRate,
    gradedCount,
    avgScore,
    avgHoursFromPublish,
    avgHoursBeforeDeadline,
    completionRate,
    setbacksCount,
    recoveredCount,
    lateCount,
    lowScoreCount,
    collabEvents: Number(collabRow?.events ?? 0),
    collabPoints: Number(collabRow?.points ?? 0),
    nearDeadlineOnTimeCount,
    nearDeadlineShare,
    avgNearDeadlineHours,
  };
}

interface TitleCandidate {
  id: WrappedTitleId;
  rawScore: number;
  highlightMetric: string;
  reasonText: string;
}

function buildTitleCandidates(m: StudentTitleMetrics): TitleCandidate[] {
  const candidates: TitleCandidate[] = [];
  const t = WRAPPED_TITLE_THRESHOLDS;

  // 1. Sang Kilat Deadline — rata-rata paling cepat mengumpulkan tugas
  const hasPublishSpeed =
    m.avgHoursFromPublish !== null &&
    m.avgHoursFromPublish <= t.kilat_deadline.maxAvgHoursFromPublish;
  const hasDeadlineMargin =
    m.avgHoursBeforeDeadline !== null &&
    m.avgHoursBeforeDeadline >= t.kilat_deadline.minAvgHoursBeforeDeadline;
  if (m.submittedCount >= t.kilat_deadline.minSubmissions && (hasPublishSpeed || hasDeadlineMargin)) {
    const rawScore =
      m.avgHoursBeforeDeadline !== null
        ? m.avgHoursBeforeDeadline
        : Math.max(0, 72 - (m.avgHoursFromPublish ?? 72));
    const metricText =
      m.avgHoursBeforeDeadline !== null
        ? `${formatDurationHours(m.avgHoursBeforeDeadline)} lebih awal`
        : `${formatDurationHours(m.avgHoursFromPublish ?? 0)} sejak terbit`;
    const detail =
      m.avgHoursBeforeDeadline !== null
        ? `rata-rata ${formatDurationHours(m.avgHoursBeforeDeadline)} sebelum batas waktu`
        : `rata-rata ${formatDurationHours(m.avgHoursFromPublish ?? 0)} setelah tugas diberikan`;
    candidates.push({
      id: 'kilat_deadline',
      rawScore,
      highlightMetric: metricText,
      reasonText: `Kamu menuntaskan ${m.submittedCount} tugas dengan kecepatan luar biasa, ${detail}. Inisiatifmu memulai lebih awal membuat langkah belajarmu selalu selangkah di depan.`,
    });
  }

  // 2. Arsitek Pengetahuan — rata-rata nilai tertinggi
  if (
    m.gradedCount >= t.arsitek_pengetahuan.minGradedSubmissions &&
    m.avgScore !== null &&
    m.avgScore >= t.arsitek_pengetahuan.minAvgScore
  ) {
    candidates.push({
      id: 'arsitek_pengetahuan',
      rawScore: m.avgScore,
      highlightMetric: `Rata-rata ${m.avgScore.toLocaleString('id-ID')}`,
      reasonText: `Dari ${m.gradedCount} tugas yang sudah dinilai, kamu berhasil menjaga rata-rata nilai ${m.avgScore.toLocaleString('id-ID')}. Kualitas pemahaman dan ketelitianmu dalam setiap karya benar-benar menonjol di kelas.`,
    });
  }

  // 3. Benteng Pantang Runtuh — tetap mengumpulkan semua tugas, termasuk setelah terlambat/nilai rendah
  if (
    m.totalAssigned >= t.benteng_pantang_runtuh.minTotalAssigned &&
    m.completionRate >= t.benteng_pantang_runtuh.requiredCompletionRate &&
    m.setbacksCount >= t.benteng_pantang_runtuh.minSetbacksOvercome
  ) {
    const rawScore = m.totalAssigned * 10 + m.setbacksCount * 8 + m.recoveredCount * 6;
    const setbackNotes: string[] = [];
    if (m.lateCount > 0) setbackNotes.push(`${m.lateCount} tugas yang sempat lewat tenggat`);
    if (m.lowScoreCount > 0) setbackNotes.push(`${m.lowScoreCount} tugas bernilai menantang`);
    const challengePhrase =
      setbackNotes.length > 0 ? setbackNotes.join(' dan ') : 'tantangan di perjalanan';
    candidates.push({
      id: 'benteng_pantang_runtuh',
      rawScore,
      highlightMetric: `${m.submittedCount}/${m.totalAssigned} Tugas Tuntas`,
      reasonText: `Kamu menuntaskan seluruh ${m.submittedCount} dari ${m.totalAssigned} tugas (100%) tanpa pernah meninggalkan satu pun di belakang. Bahkan setelah melewati ${challengePhrase}, kamu tetap bangkit dan menyelesaikan semuanya sampai akhir.`,
    });
  }

  // 4. Penjaga Konsistensi — persentase tepat waktu tertinggi
  if (
    m.submittedCount >= t.penjaga_konsistensi.minSubmissions &&
    m.onTimeRate >= t.penjaga_konsistensi.minOnTimeRate
  ) {
    const rawScore = m.onTimeRate + m.submittedCount * 1.5;
    candidates.push({
      id: 'penjaga_konsistensi',
      rawScore,
      highlightMetric: `${m.onTimeRate.toLocaleString('id-ID')}% Tepat Waktu`,
      reasonText: `Sebanyak ${m.onTimeCount} dari ${m.submittedCount} tugas yang kamu kirimkan tiba tepat waktu (${m.onTimeRate.toLocaleString('id-ID')}%). Ketekunan menjaga ritme seperti ini membuktikan kamu sangat bisa diandalkan di setiap sesi.`,
    });
  }

  // 5. Penggerak Kolaborasi — paling aktif berdiskusi / bertanya / kerja kelompok
  if (
    m.collabEvents >= t.penggerak_kolaborasi.minCollabEvents &&
    m.collabPoints >= t.penggerak_kolaborasi.minCollabPoints
  ) {
    const rawScore = m.collabPoints + m.collabEvents * 2;
    candidates.push({
      id: 'penggerak_kolaborasi',
      rawScore,
      highlightMetric: `${m.collabEvents} Kontribusi · +${m.collabPoints} Poin`,
      reasonText: `Kamu mencatatkan ${m.collabEvents} kontribusi diskusi dan tanya jawab dengan total +${m.collabPoints} poin keaktifan kelas. Energi positif dan keberanianmu berbagi ide membuat suasana belajar bersama jauh lebih hidup.`,
    });
  }

  // 6. Ksatria Detik Terakhir — sering mengumpulkan mendekati deadline tapi tetap tepat waktu
  if (
    m.submittedCount >= t.ksatria_detik_terakhir.minSubmissions &&
    m.nearDeadlineOnTimeCount >= t.ksatria_detik_terakhir.minNearDeadlineOnTimeCount &&
    m.nearDeadlineShare >= t.ksatria_detik_terakhir.minNearDeadlineShare
  ) {
    const rawScore = m.nearDeadlineShare * 60 + m.nearDeadlineOnTimeCount * 12;
    const avgLabel =
      m.avgNearDeadlineHours !== null
        ? `rata-rata ${formatDurationHours(m.avgNearDeadlineHours)} sebelum batas waktu`
        : 'tepat menjelang tenggat';
    candidates.push({
      id: 'ksatria_detik_terakhir',
      rawScore,
      highlightMetric: `${m.nearDeadlineOnTimeCount} Tugas Dekat Tenggat`,
      reasonText: `Kamu menyelesaikan ${m.nearDeadlineOnTimeCount} dari ${m.onTimeCount} tugas tepat waktumu di momen mendekati deadline (${avgLabel}). Di bawah tekanan waktu sekalipun, kamu tetap tenang dan berhasil sampai sebelum garis akhir!`,
    });
  }

  return candidates;
}

function buildFallbackTitle(m: StudentTitleMetrics | null): WrappedSemesterTitle {
  const cfg = WRAPPED_TITLE_CATALOG.penjelajah_bertumbuh;
  let reasonText =
    'Perjalanan belajarmu baru saja membuka lembaran awal yang menjanjikan. Setiap langkah kecil dan kehadiranmu hari ini sedang membangun fondasi kuat untuk pencapaian besar di semester depan.';
  let highlightMetric = 'Langkah Bertumbuh';

  if (m && m.submittedCount > 0) {
    const totalInfo = m.totalAssigned > 0 ? ` dari ${m.totalAssigned} tugas kelas` : '';
    const extraScore = m.avgScore !== null ? ` dengan rata-rata nilai ${m.avgScore.toLocaleString('id-ID')}` : '';
    highlightMetric =
      m.totalAssigned > 0 ? `${m.submittedCount}/${m.totalAssigned} Tugas` : `${m.submittedCount} Tugas`;
    reasonText = `Kamu telah mengumpulkan ${m.submittedCount}${totalInfo}${extraScore} sepanjang periode ini. Tidak semua perjalanan harus terburu-buru—konsistensimu melangkah maju patut dirayakan dengan bangga!`;
  } else if (m && m.collabEvents > 0) {
    highlightMetric = `${m.collabEvents} Kontribusi`;
    reasonText = `Kamu tercatat memberikan ${m.collabEvents} kontribusi aktif di kelas (+${m.collabPoints} poin). Keberanianmu mulai terlibat adalah awal yang sangat baik untuk tumbuh lebih bersinar di semester mendatang.`;
  }

  return {
    id: cfg.id,
    name: cfg.name,
    familiarName: cfg.familiarName,
    familiarMeaning: cfg.familiarMeaning,
    stampTopText: cfg.stampTopText,
    stampBottomText: cfg.stampBottomText,
    reasonText,
    encouragement: cfg.encouragement,
    standoutScore: 0,
    highlightMetric,
  };
}

const MIN_SPREAD_BY_TITLE: Record<Exclude<WrappedTitleId, 'penjelajah_bertumbuh'>, number> = {
  kilat_deadline: 18,
  arsitek_pengetahuan: 5,
  benteng_pantang_runtuh: 8,
  penjaga_konsistensi: 6,
  penggerak_kolaborasi: 8,
  ksatria_detik_terakhir: 15,
};

/**
 * Menghitung SATU gelar utama untuk setiap mahasiswa di dalam kohort
 * berdasarkan data nyata (tanpa acak & tanpa angka palsu).
 * Menerima opsional `customDb` agar dapat diuji secara terisolasi tanpa menimpa data asli.
 */
export function computeSemesterTitlesForCohort(
  studentIds: string[],
  customDb?: DatabaseSync
): Map<string, WrappedSemesterTitle> {
  const targetDb = customDb ?? db;
  const result = new Map<string, WrappedSemesterTitle>();
  if (studentIds.length === 0) return result;

  const uniqueIds = Array.from(new Set(studentIds));
  const metricsByStudent = new Map<string, StudentTitleMetrics>();
  const candidatesByStudent = new Map<string, TitleCandidate[]>();
  const poolByTitle = new Map<WrappedTitleId, number[]>();

  for (const sid of uniqueIds) {
    const metrics = collectStudentTitleMetrics(targetDb, sid);
    if (!metrics) continue;
    metricsByStudent.set(sid, metrics);
    const cands = buildTitleCandidates(metrics);
    candidatesByStudent.set(sid, cands);
    for (const c of cands) {
      const arr = poolByTitle.get(c.id) ?? [];
      arr.push(c.rawScore);
      poolByTitle.set(c.id, arr);
    }
  }

  // Baseline stats per title across eligible peers (using raw distributions for fair comparison)
  const statsByTitle = new Map<
    WrappedTitleId,
    { mean: number; spread: number; max: number }
  >();
  for (const [titleId, scores] of poolByTitle.entries()) {
    if (titleId === 'penjelajah_bertumbuh' || scores.length === 0) continue;
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance =
      scores.length > 1
        ? scores.reduce((acc, s) => acc + (s - mean) ** 2, 0) / scores.length
        : 0;
    const stdDev = Math.sqrt(variance);
    const floor = MIN_SPREAD_BY_TITLE[titleId];
    statsByTitle.set(titleId, {
      mean,
      spread: Math.max(stdDev, floor),
      max: Math.max(...scores),
    });
  }

  // Also gather global peer averages for key metrics so a single eligible student
  // who leads the entire class gets a meaningful positive standout score.
  const allMetrics = Array.from(metricsByStudent.values());
  const globalBaseline = {
    speed: (() => {
      const vals = allMetrics
        .map((m) => m.avgHoursBeforeDeadline)
        .filter((v): v is number => v !== null);
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    })(),
    score: (() => {
      const vals = allMetrics.map((m) => m.avgScore).filter((v): v is number => v !== null);
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    })(),
    onTimeRate: (() => {
      const vals = allMetrics.filter((m) => m.submittedCount > 0).map((m) => m.onTimeRate);
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    })(),
    collab: (() => {
      const vals = allMetrics.map((m) => m.collabPoints + m.collabEvents * 2);
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    })(),
    nearDeadline: (() => {
      const vals = allMetrics
        .filter((m) => m.submittedCount > 0)
        .map((m) => m.nearDeadlineShare * 60 + m.nearDeadlineOnTimeCount * 12);
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    })(),
  };

  for (const sid of uniqueIds) {
    const metrics = metricsByStudent.get(sid) ?? null;
    const cands = candidatesByStudent.get(sid) ?? [];

    if (cands.length === 0) {
      result.set(sid, buildFallbackTitle(metrics));
      continue;
    }

    let best: TitleCandidate | null = null;
    let bestScore = -Infinity;

    for (const c of cands) {
      if (c.id === 'penjelajah_bertumbuh') continue;
      const pool = poolByTitle.get(c.id) ?? [];
      const stat = statsByTitle.get(c.id)!;
      let standout: number;

      if (pool.length >= 2) {
        standout = (c.rawScore - stat.mean) / stat.spread;
        if (c.rawScore >= stat.max - 1e-6) {
          standout += 0.35; // Highlight clear #1 leader in that trait
        }
      } else {
        // Only student qualifying for this trait in the cohort -> measure how far above cohort average
        const floor = MIN_SPREAD_BY_TITLE[c.id];
        if (c.id === 'kilat_deadline' && globalBaseline.speed !== null && metrics?.avgHoursBeforeDeadline !== null) {
          standout = ((metrics!.avgHoursBeforeDeadline ?? 0) - globalBaseline.speed) / floor + 0.6;
        } else if (c.id === 'arsitek_pengetahuan' && globalBaseline.score !== null) {
          standout = (c.rawScore - globalBaseline.score) / floor + 0.6;
        } else if (c.id === 'penjaga_konsistensi' && globalBaseline.onTimeRate !== null) {
          standout = ((metrics?.onTimeRate ?? 0) - globalBaseline.onTimeRate) / floor + 0.4;
        } else if (c.id === 'penggerak_kolaborasi' && globalBaseline.collab !== null) {
          standout = (c.rawScore - globalBaseline.collab) / floor + 0.6;
        } else if (c.id === 'ksatria_detik_terakhir' && globalBaseline.nearDeadline !== null) {
          standout = (c.rawScore - globalBaseline.nearDeadline) / floor + 0.6;
        } else if (c.id === 'benteng_pantang_runtuh') {
          standout = 1.25 + (metrics?.setbacksCount ?? 0) * 0.25;
        } else {
          standout = 0.8;
        }
      }

      if (standout > bestScore) {
        bestScore = standout;
        best = c;
      }
    }

    if (!best) {
      result.set(sid, buildFallbackTitle(metrics));
      continue;
    }

    const cfg = WRAPPED_TITLE_CATALOG[best.id];
    result.set(sid, {
      id: cfg.id,
      name: cfg.name,
      familiarName: cfg.familiarName,
      familiarMeaning: cfg.familiarMeaning,
      stampTopText: cfg.stampTopText,
      stampBottomText: cfg.stampBottomText,
      reasonText: best.reasonText,
      encouragement: cfg.encouragement,
      standoutScore: roundOne(bestScore),
      highlightMetric: best.highlightMetric,
    });
  }

  return result;
}

function computeBestMeetingPresentStreak(records: Array<{ status: string }>): number {
  let best = 0;
  let current = 0;
  for (const r of records) {
    if (r.status === 'hadir') {
      current++;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }
  return best;
}

function computeRankFromList(
  rows: Array<{ id: string }>,
  studentId: string
): { rank: number; total: number } {
  const idx = rows.findIndex((r) => r.id === studentId);
  return { rank: idx >= 0 ? idx + 1 : 0, total: rows.length };
}

export interface HistoricalTop5Result {
  everTop5: boolean;
  bestRankEver: number | null;
  bestRankTotal: number | null;
  bestRankScopeLabel: string | null;
  bestRankDate: string | null;
  bestRankIsCurrent: boolean;
}

function formatIndonesianShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const [y, m, d] = parts;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const mLabel = months[m - 1];
  if (!mLabel) return isoDate;
  return `${d} ${mLabel} ${y}`;
}

/**
 * Menelusuri riwayat harian point_transactions serta peringkat terkini
 * untuk mengetahui secara jujur apakah mahasiswa pernah menembus 5 besar leaderboard
 * (Kelas, Prodi, atau Semua Kelas) dengan minimal 5 peserta di cakupan tersebut.
 */
export function computeHistoricalTop5Leaderboard(
  studentId: string,
  classId: string,
  studyProgramId: string,
  className: string,
  studyProgramName: string,
  targetDb: DatabaseSync = db
): HistoricalTop5Result {
  const allStudents = targetDb
    .prepare(`SELECT id, full_name, class_id, study_program_id, total_points FROM students`)
    .all() as Array<{
    id: string;
    full_name: string;
    class_id: string;
    study_program_id: string;
    total_points: number;
  }>;

  const none: HistoricalTop5Result = {
    everTop5: false,
    bestRankEver: null,
    bestRankTotal: null,
    bestRankScopeLabel: null,
    bestRankDate: null,
    bestRankIsCurrent: false,
  };

  const me = allStudents.find((s) => s.id === studentId);
  if (!me) return none;

  const scopes = [
    {
      label: 'Semua Kelas',
      priority: 3,
      peers: allStudents,
    },
    {
      label: `Prodi ${studyProgramName}`,
      priority: 2,
      peers: allStudents.filter((s) => s.study_program_id === studyProgramId),
    },
    {
      label: `Kelas ${className}`,
      priority: 1,
      peers: allStudents.filter((s) => s.class_id === classId),
    },
  ].filter((sc) => sc.peers.length >= 5);

  if (scopes.length === 0) return none;

  type BestRankCandidate = {
    rank: number;
    total: number;
    scopeLabel: string;
    scopePriority: number;
    date: string | null;
    isCurrent: boolean;
  };
  const bestHolder: { value: BestRankCandidate | null } = { value: null };

  const consider = (
    rank: number,
    total: number,
    scopeLabel: string,
    scopePriority: number,
    date: string | null,
    isCurrent: boolean
  ) => {
    if (rank <= 0 || rank > 5 || total < 5) return;
    const currentBest = bestHolder.value;
    if (
      !currentBest ||
      rank < currentBest.rank ||
      (rank === currentBest.rank && scopePriority > currentBest.scopePriority) ||
      (rank === currentBest.rank &&
        scopePriority === currentBest.scopePriority &&
        isCurrent &&
        !currentBest.isCurrent)
    ) {
      bestHolder.value = { rank, total, scopeLabel, scopePriority, date, isCurrent };
    }
  };

  // 1. Cek riwayat harian berdasarkan akumulasi point_transactions
  const txRows = targetDb
    .prepare(`
      SELECT student_id, date(created_at) AS tx_date, SUM(amount) AS day_amount
      FROM point_transactions
      GROUP BY student_id, date(created_at)
      ORDER BY tx_date ASC
    `)
    .all() as Array<{ student_id: string; tx_date: string; day_amount: number }>;

  const running = new Map<string, number>();
  for (const s of allStudents) running.set(s.id, 0);

  let i = 0;
  while (i < txRows.length) {
    const day = txRows[i].tx_date;
    while (i < txRows.length && txRows[i].tx_date === day) {
      const row = txRows[i];
      running.set(row.student_id, (running.get(row.student_id) ?? 0) + Number(row.day_amount ?? 0));
      i++;
    }

    const myPts = running.get(studentId) ?? 0;
    if (myPts <= 0) continue;

    for (const sc of scopes) {
      const sorted = [...sc.peers].sort((a, b) => {
        const diff = (running.get(b.id) ?? 0) - (running.get(a.id) ?? 0);
        if (diff !== 0) return diff;
        return a.full_name.localeCompare(b.full_name);
      });
      const rank = sorted.findIndex((p) => p.id === studentId) + 1;
      consider(rank, sorted.length, sc.label, sc.priority, day, false);
    }
  }

  // 2. Cek peringkat saat ini (live total_points di tabel students)
  if (Number(me.total_points ?? 0) > 0) {
    for (const sc of scopes) {
      const sorted = [...sc.peers].sort((a, b) => {
        const diff = Number(b.total_points ?? 0) - Number(a.total_points ?? 0);
        if (diff !== 0) return diff;
        return a.full_name.localeCompare(b.full_name);
      });
      const rank = sorted.findIndex((p) => p.id === studentId) + 1;
      consider(rank, sorted.length, sc.label, sc.priority, null, true);
    }
  }

  const best = bestHolder.value;
  if (!best) return none;
  return {
    everTop5: true,
    bestRankEver: best.rank,
    bestRankTotal: best.total,
    bestRankScopeLabel: best.scopeLabel,
    bestRankDate: best.date,
    bestRankIsCurrent: best.isCurrent,
  };
}

export function buildWrappedSnapshotForStudent(
  studentId: string,
  meta: {
    editionTitle: string;
    periodLabel: string;
    adminMessage: string;
    publishedByName: string;
    publishedAt: string;
  },
  precomputedSemesterTitle?: WrappedSemesterTitle
): WrappedSnapshotData | null {
  const student = db
    .prepare(`
      SELECT s.id, s.nim, s.full_name, s.status, s.class_id, s.study_program_id,
             s.total_points, s.total_exp, s.current_level,
             c.name AS class_name, sp.name AS study_program_name,
             COALESCE(ls.current_streak, 0) AS current_streak,
             COALESCE(ls.best_streak, 0) AS best_streak,
             COALESCE(ls.total_login_days, 0) AS total_login_days
      FROM students s
      JOIN classes c ON c.id = s.class_id
      JOIN study_programs sp ON sp.id = s.study_program_id
      LEFT JOIN login_streaks ls ON ls.student_id = s.id
      WHERE s.id = ?
    `)
    .get(studentId) as Record<string, any> | undefined;

  if (!student) return null;

  const settings = getSystemSettings();
  const sortedLevels = [...settings.levels].sort((a, b) => a.min_exp - b.min_exp);
  const currentLvl =
    sortedLevels.find((l) => l.level === Number(student.current_level)) ?? sortedLevels[0];

  // Attendance stats
  const attRows = db
    .prepare(`
      SELECT attendance_date, meeting_number, status
      FROM attendance
      WHERE student_id = ?
      ORDER BY attendance_date ASC, meeting_number ASC
    `)
    .all(studentId) as Array<{ attendance_date: string; meeting_number: number; status: string }>;

  let hadir = 0;
  let izin = 0;
  let sakit = 0;
  let alpha = 0;
  for (const r of attRows) {
    if (r.status === 'hadir') hadir++;
    else if (r.status === 'izin') izin++;
    else if (r.status === 'sakit') sakit++;
    else if (r.status === 'alpha') alpha++;
  }
  const attTotal = attRows.length;
  const attRate = attTotal > 0 ? Math.round((hadir / attTotal) * 100) : 0;
  const bestMeetingStreak = computeBestMeetingPresentStreak(attRows);

  let attHeadline = 'Langkah Pertama Sudah Dimulai';
  let attMessage =
    'Setiap kehadiran adalah investasi terbaik untuk masa depanmu. Terus jaga ritme hadir di kelas!';
  if (attTotal > 0 && attRate >= 95) {
    attHeadline = 'Kehadiran Hampir Sempurna!';
    attMessage = `Luar biasa! Kamu hadir di ${hadir} dari ${attTotal} pertemuan (${attRate}%). Disiplinmu benar-benar layak diapresiasi setinggi-tingginya.`;
  } else if (attTotal > 0 && attRate >= 85) {
    attHeadline = 'Konsistensi yang Mengagumkan!';
    attMessage = `Kamu mempertahankan tingkat kehadiran ${attRate}% dengan ${hadir} sesi hadir. Kamu adalah bukti bahwa konsistensi selalu membuahkan hasil.`;
  } else if (attTotal > 0 && attRate >= 70) {
    attHeadline = 'Hadir dengan Semangat Stabil';
    attMessage = `${hadir} pertemuan telah kamu lewati bersama kelas (${attRate}% kehadiran). Terus tingkatkan di bab perjalanan berikutnya!`;
  } else if (attTotal > 0) {
    attHeadline = 'Setiap Pertemuan Berarti';
    attMessage = `Kamu tercatat hadir sebanyak ${hadir} kali dari ${attTotal} pertemuan. Semangat terus untuk mengejar rekor terbaikmu ke depan!`;
  }

  // Assignments stats
  const assignedRow = db
    .prepare(`
      SELECT COUNT(DISTINCT a.id) AS total
      FROM assignments a
      JOIN assignment_targets at ON at.assignment_id = a.id
      WHERE at.class_id = ?
    `)
    .get(student.class_id) as { total: number };
  const totalAssigned = Number(assignedRow?.total ?? 0);

  const subRows = db
    .prepare(`
      SELECT sub.status, sub.score, sub.awarded_points, a.title
      FROM submissions sub
      JOIN assignments a ON a.id = sub.assignment_id
      JOIN assignment_targets at ON at.assignment_id = a.id AND at.class_id = ?
      WHERE sub.student_id = ?
      ORDER BY COALESCE(sub.score, -1) DESC, sub.submitted_at ASC
    `)
    .all(student.class_id, studentId) as Array<{
    status: string;
    score: number | null;
    awarded_points: number;
    title: string;
  }>;

  const submitted = subRows.length;
  const onTime = subRows.filter((s) => s.status !== 'late').length;
  const gradedRows = subRows.filter((s) => s.score !== null && Number.isFinite(Number(s.score)));
  const graded = gradedRows.length;
  const avgScore =
    graded > 0
      ? Math.round(
          (gradedRows.reduce((acc, s) => acc + Number(s.score ?? 0), 0) / graded) * 10
        ) / 10
      : null;
  const bestRow = gradedRows[0] ?? subRows[0] ?? null;
  const bestScore = bestRow && bestRow.score !== null ? Number(bestRow.score) : null;
  const bestAssignmentTitle = bestRow ? String(bestRow.title) : null;
  const completionRate =
    totalAssigned > 0 ? Math.min(100, Math.round((submitted / totalAssigned) * 100)) : 0;

  let assignHeadline = 'Siap Menaklukkan Tantangan Baru';
  let assignMessage =
    'Setiap tugas yang kamu selesaikan membangun portofolio dan ketajaman berpikirmu. Terus berkarya!';
  if (totalAssigned > 0 && completionRate === 100) {
    assignHeadline = 'Tuntas Tanpa Satu Pun Terlewat!';
    assignMessage = `Hebat sekali! Seluruh ${submitted} dari ${totalAssigned} tugas kelas telah kamu kumpulkan${avgScore !== null ? ` dengan rata-rata nilai ${avgScore}` : ''}.`;
  } else if (submitted > 0 && completionRate >= 75) {
    assignHeadline = 'Eksekutor Tugas yang Andal';
    assignMessage = `Kamu menyelesaikan ${submitted} dari ${totalAssigned} tugas (${completionRate}%)${bestAssignmentTitle ? ` dan tampil kuat di "${bestAssignmentTitle}"` : ''}.`;
  } else if (submitted > 0) {
    assignHeadline = 'Karya Nyata yang Telah Lahir';
    assignMessage = `Sebanyak ${submitted} tugas sudah kamu kirimkan. Terus asah konsistensimu agar semakin banyak karya terbaik yang tercipta!`;
  }

  // Points breakdown & ranks
  const ptRows = db
    .prepare(`
      SELECT source, reference_type, amount
      FROM point_transactions
      WHERE student_id = ?
    `)
    .all(studentId) as Array<{ source: string; reference_type: string | null; amount: number }>;

  let fromAttendance = 0;
  let fromAssignments = 0;
  let fromActivity = 0;
  let fromBonus = 0;
  for (const pt of ptRows) {
    const amt = Number(pt.amount ?? 0);
    if (
      pt.source === 'attendance' ||
      pt.reference_type === 'attendance' ||
      pt.reference_type === 'attendance_adjust'
    ) {
      fromAttendance += amt;
    } else if (pt.source === 'assignment' || pt.reference_type === 'submission') {
      fromAssignments += amt;
    } else if (['question', 'critical_question', 'discussion'].includes(pt.source)) {
      fromActivity += amt;
    } else {
      fromBonus += amt;
    }
  }

  const sourceCandidates = [
    { label: 'Absensi', val: fromAttendance },
    { label: 'Tugas & Penilaian', val: fromAssignments },
    { label: 'Keaktifan Kelas', val: fromActivity },
    { label: 'Bonus & Apresiasi', val: fromBonus },
  ].sort((a, b) => b.val - a.val);
  const topSourceLabel =
    sourceCandidates[0] && sourceCandidates[0].val > 0
      ? sourceCandidates[0].label
      : 'Belum Tercatat';

  const classPeers = db
    .prepare(`SELECT id FROM students WHERE class_id = ? ORDER BY total_points DESC, full_name ASC`)
    .all(student.class_id) as Array<{ id: string }>;
  const programPeers = db
    .prepare(
      `SELECT id FROM students WHERE study_program_id = ? ORDER BY total_points DESC, full_name ASC`
    )
    .all(student.study_program_id) as Array<{ id: string }>;

  const { rank: classRank, total: classTotal } = computeRankFromList(classPeers, studentId);
  const { rank: programRank, total: programTotal } = computeRankFromList(programPeers, studentId);
  const top5History = computeHistoricalTop5Leaderboard(
    studentId,
    student.class_id,
    student.study_program_id,
    String(student.class_name),
    String(student.study_program_name)
  );

  const totalPoints = Number(student.total_points ?? 0);
  let ptsHeadline = 'Poin Akademik yang Terus Bertumbuh';
  let ptsMessage = `Total ${totalPoints.toLocaleString('id-ID')} poin terkumpul dari usahamu di IT AZRIL CLAS.`;
  if (classRank === 1 && classTotal > 1) {
    ptsHeadline = 'Juara #1 di Kelasmu!';
    ptsMessage = `Pencapaian luar biasa! Kamu memimpin puncak klasemen kelas ${student.class_name} dengan ${totalPoints.toLocaleString('id-ID')} poin akademik.`;
  } else if (classRank > 0 && classRank <= 3 && classTotal >= 3) {
    ptsHeadline = `Podium Top 3 Kelas (${student.class_name})!`;
    ptsMessage = `Kamu berdiri di peringkat #${classRank} dari ${classTotal} mahasiswa dengan ${totalPoints.toLocaleString('id-ID')} poin akademik. Kerja kerasmu benar-benar terlihat!`;
  } else if (top5History.everTop5 && top5History.bestRankEver !== null) {
    const scopeTxt = top5History.bestRankScopeLabel ?? 'Leaderboard';
    const whenTxt =
      !top5History.bestRankIsCurrent && top5History.bestRankDate
        ? ` pada ${formatIndonesianShortDate(top5History.bestRankDate)}`
        : '';
    ptsHeadline = 'Pernah Menembus 5 Besar Leaderboard!';
    ptsMessage = `Hebat! Kamu ${top5History.bestRankIsCurrent ? 'berada' : 'pernah berada'} di peringkat #${top5History.bestRankEver} dari ${top5History.bestRankTotal} mahasiswa di ${scopeTxt}${whenTxt} dengan akumulasi ${totalPoints.toLocaleString('id-ID')} poin.`;
  } else if (classRank > 0 && classTotal > 0 && classRank <= Math.ceil(classTotal / 3)) {
    ptsHeadline = 'Menonjol di Jajaran Teratas!';
    ptsMessage = `Peringkat #${classRank} di kelasmu dengan sumber poin terbesar dari ${topSourceLabel}. Pertahankan momentum terbaik ini!`;
  }

  // Materials & achievements
  const matTotalRow = db
    .prepare(`
      SELECT COUNT(DISTINCT m.id) AS total
      FROM materials m
      JOIN material_targets mt ON mt.material_id = m.id
      WHERE mt.class_id = ? AND m.is_published = 1
    `)
    .get(student.class_id) as { total: number };
  const matCompletedRow = db
    .prepare(`
      SELECT COUNT(DISTINCT mp.material_id) AS completed
      FROM material_progress mp
      JOIN materials m ON m.id = mp.material_id
      JOIN material_targets mt ON mt.material_id = m.id
      WHERE mp.student_id = ? AND mt.class_id = ? AND m.is_published = 1 AND mp.status = 'completed'
    `)
    .get(studentId, student.class_id) as { completed: number };

  const materialsTotal = Number(matTotalRow?.total ?? 0);
  const materialsCompleted = Number(matCompletedRow?.completed ?? 0);
  const materialsPercent =
    materialsTotal > 0 ? Math.min(100, Math.round((materialsCompleted / materialsTotal) * 100)) : 0;

  const achRows = db
    .prepare(`
      SELECT a.title
      FROM student_achievements sa
      JOIN achievements a ON a.id = sa.achievement_id
      WHERE sa.student_id = ?
      ORDER BY a.streak_required ASC
    `)
    .all(studentId) as Array<{ title: string }>;

  const achievements = achRows.map((a) => a.title);
  const totalExp = Number(student.total_exp ?? 0);
  const currentStreak = Number(student.current_streak ?? 0);
  const bestStreak = Number(student.best_streak ?? 0);
  const totalLoginDays = Number(student.total_login_days ?? 0);

  let growthHeadline = 'Perjalanan Belajar yang Terus Naik';
  let growthMessage = `Level ${student.current_level} (${currentLvl?.title ?? 'Learner'}) dengan ${totalExp.toLocaleString('id-ID')} EXP dan ${totalLoginDays} hari aktif belajar.`;
  if (bestStreak >= 14) {
    growthHeadline = 'Disiplin Harian Kelas Atas!';
    growthMessage = `Rekor streak ${bestStreak} hari berturut-turut membuktikan semangat belajarmu tak mudah padam. Kamu kini berada di Level ${student.current_level}.`;
  } else if (materialsTotal > 0 && materialsPercent >= 80) {
    growthHeadline = 'Penjelajah Materi yang Tekun!';
    growthMessage = `Kamu telah menuntaskan ${materialsCompleted} dari ${materialsTotal} materi (${materialsPercent}%) dan mencapai ${totalExp.toLocaleString('id-ID')} EXP.`;
  }

  // Honors (strictly derived from real thresholds)
  const honors: WrappedHonor[] = [];
  if (classRank === 1 && classTotal > 1) {
    honors.push({
      id: 'rank-1',
      title: 'Peringkat #1 Kelas',
      description: `Memimpin klasemen ${student.class_name} dengan poin tertinggi.`,
      metric: `#1 / ${classTotal}`,
    });
  } else if (classRank > 0 && classRank <= 3 && classTotal >= 3) {
    honors.push({
      id: 'top-3',
      title: 'Podium Top 3 Kelas',
      description: `Berhasil menembus tiga besar di kelas ${student.class_name}.`,
      metric: `#${classRank} / ${classTotal}`,
    });
  }

  if (top5History.everTop5 && top5History.bestRankEver !== null) {
    const scopeTxt = top5History.bestRankScopeLabel ?? 'Leaderboard';
    const isSameCurrentClassHonor =
      top5History.bestRankIsCurrent &&
      scopeTxt === `Kelas ${student.class_name}` &&
      classRank > 0 &&
      classRank <= 3;
    if (!isSameCurrentClassHonor) {
      const dateNote =
        !top5History.bestRankIsCurrent && top5History.bestRankDate
          ? ` (${formatIndonesianShortDate(top5History.bestRankDate)})`
          : '';
      honors.push({
        id: 'ever-top-5',
        title: 'Pernah 5 Besar Leaderboard',
        description: `Tercatat menembus 5 besar di ${scopeTxt}${dateNote}.`,
        metric: `Terbaik #${top5History.bestRankEver} / ${top5History.bestRankTotal}`,
      });
    }
  }

  if (attTotal > 0 && attRate >= 90) {
    honors.push({
      id: 'attendance-star',
      title: 'Bintang Kehadiran',
      description: 'Menjaga kehadiran luar biasa sepanjang pertemuan.',
      metric: `${attRate}% Hadir`,
    });
  }
  if (totalAssigned > 0 && completionRate === 100) {
    honors.push({
      id: 'task-finisher',
      title: 'Penuntas Semua Tugas',
      description: 'Tidak ada satu pun tugas kelas yang dilewatkan.',
      metric: `${submitted}/${totalAssigned}`,
    });
  }
  if (avgScore !== null && avgScore >= 90) {
    honors.push({
      id: 'high-scorer',
      title: 'Nilai Akademik Gemilang',
      description: 'Menjaga rata-rata nilai tugas di atas 90.',
      metric: `Rata-rata ${avgScore}`,
    });
  }
  if (fromActivity >= 10) {
    honors.push({
      id: 'active-voice',
      title: 'Suara Aktif Diskusi',
      description: 'Aktif bertanya dan berkontribusi dalam sesi kelas.',
      metric: `+${fromActivity} Poin`,
    });
  }
  if (bestStreak >= 7) {
    honors.push({
      id: 'streak-keeper',
      title: 'Penjaga Api Konsistensi',
      description: 'Mempertahankan login harian berturut-turut dengan tekun.',
      metric: `${bestStreak} Hari`,
    });
  }
  if (student.status === 'hijau') {
    honors.push({
      id: 'graduated',
      title: 'Predikat Lulus',
      description: 'Menyelesaikan target kelas dengan status Hijau.',
      metric: 'Lulus',
    });
  }

  if (honors.length === 0) {
    honors.push({
      id: 'learner',
      title: 'Langkah Berani Pembelajar',
      description: 'Menjadi bagian aktif dari perjalanan belajar di IT AZRIL CLAS.',
      metric: `Lv. ${student.current_level}`,
    });
    honors.push({
      id: 'momentum',
      title: 'Momentum Baru Menanti',
      description: 'Setiap poin, kehadiran, dan tugas berikutnya adalah babak baru yang membanggakan.',
      metric: `${totalPoints} Poin`,
    });
  }

  const defaultClosing =
    'Terima kasih telah hadir, bertumbuh, dan membawa energi terbaik di kelas ini. Setiap usaha kecil yang kamu lakukan hari ini sedang membentuk versi terbaik dirimu di masa depan.';

  const semesterTitle =
    precomputedSemesterTitle ??
    computeSemesterTitlesForCohort([studentId]).get(studentId);

  const snapshot: WrappedSnapshotData = {
    editionTitle: meta.editionTitle,
    periodLabel: meta.periodLabel,
    adminMessage: meta.adminMessage.trim() || defaultClosing,
    publishedByName: meta.publishedByName,
    publishedAt: meta.publishedAt,
    student: {
      id: String(student.id),
      nim: String(student.nim),
      fullName: String(student.full_name),
      className: String(student.class_name),
      studyProgramName: String(student.study_program_name),
      status: String(student.status),
    },
    attendance: {
      hadir,
      izin,
      sakit,
      alpha,
      total: attTotal,
      rate: attRate,
      bestMeetingStreak,
      headline: attHeadline,
      message: attMessage,
    },
    assignments: {
      totalAssigned,
      submitted,
      onTime,
      graded,
      completionRate,
      avgScore,
      bestScore,
      bestAssignmentTitle,
      headline: assignHeadline,
      message: assignMessage,
    },
    points: {
      totalPoints,
      fromAttendance,
      fromAssignments,
      fromActivity,
      fromBonus,
      topSourceLabel,
      classRank,
      classTotal,
      programRank,
      programTotal,
      everTop5: top5History.everTop5,
      bestRankEver: top5History.bestRankEver,
      bestRankTotal: top5History.bestRankTotal,
      bestRankScopeLabel: top5History.bestRankScopeLabel,
      bestRankDate: top5History.bestRankDate,
      bestRankIsCurrent: top5History.bestRankIsCurrent,
      headline: ptsHeadline,
      message: ptsMessage,
    },
    growth: {
      totalExp,
      currentLevel: Number(student.current_level ?? 1),
      levelTitle: currentLvl?.title ?? 'Novice Learner',
      currentStreak,
      bestStreak,
      totalLoginDays,
      achievementsCount: achievements.length,
      achievements: achievements.slice(0, 4),
      materialsCompleted,
      materialsTotal,
      materialsPercent,
      headline: growthHeadline,
      message: growthMessage,
    },
    honors: honors.slice(0, 4),
    closingQuote:
      '“Bangga dengan setiap langkah yang telah kamu tempuh — teruslah belajar, bertumbuh, dan bersinar.”',
    semesterTitle,
  };

  snapshot.personalPrayer = buildPersonalPrayerForSnapshot(snapshot);
  return snapshot;
}
