import type { DatabaseSync } from 'node:sqlite';
import { db } from './db.ts';
import type {
  AdminWrappedSnapshotData,
  AdminWrappedTitleId,
  WrappedHonorItem,
  WrappedSemesterTitle,
  WrappedTitleId,
} from '../src/types/index.ts';

interface AdminTitleConfig {
  adminTitleId: AdminWrappedTitleId;
  visualTitleId: WrappedTitleId; // Maps cleanly to existing circular SVG stamps & familiar animals
  name: string;
  familiarName: string;
  familiarMeaning: string;
  stampTopText: string;
  stampBottomText: string;
  encouragement: string;
}

const ADMIN_TITLE_CATALOG: Record<AdminWrappedTitleId, AdminTitleConfig> = {
  arsitek_kelas: {
    adminTitleId: 'arsitek_kelas',
    visualTitleId: 'arsitek_pengetahuan',
    name: 'Arsitek Ekosistem Kelas',
    familiarName: 'Burung Hantu',
    familiarMeaning: 'Kebijaksanaan & ketelitian merancang ruang belajar',
    stampTopText: 'ARSITEK EKOSISTEM KELAS',
    stampBottomText: 'KEBIJAKSANAAN & STRUKTUR',
    encouragement:
      'Struktur materi dan tugas yang kamu susun menjadi kompas berharga bagi mahasiswa—terus hadirkan pembelajaran yang jernih di semester depan.',
  },
  penilai_berdedikasi: {
    adminTitleId: 'penilai_berdedikasi',
    visualTitleId: 'penjaga_konsistensi',
    name: 'Penilai Berdedikasi',
    familiarName: 'Semut',
    familiarMeaning: 'Ketekunan memeriksa setiap karya dengan saksama',
    stampTopText: 'PENILAI BERDEDIKASI',
    stampBottomText: 'KETEKUNAN & APRESIASI',
    encouragement:
      'Setiap umpan balik yang kamu berikan menumbuhkan kepercayaan diri mahasiswa—terima kasih atas ketelitianmu sepanjang periode ini.',
  },
  penggerak_semangat: {
    adminTitleId: 'penggerak_semangat',
    visualTitleId: 'penggerak_kolaborasi',
    name: 'Penggerak Semangat Kelas',
    familiarName: 'Lumba-lumba',
    familiarMeaning: 'Energi positif & menghidupkan dialog belajar',
    stampTopText: 'PENGGERAK SEMANGAT',
    stampBottomText: 'KOLABORASI & APRESIASI',
    encouragement:
      'Apresiasimu membuat ruang kelas terasa hidup dan hangat—terus nyalakan keberanian mahasiswa untuk bertanya dan berkarya.',
  },
  penjaga_ritme: {
    adminTitleId: 'penjaga_ritme',
    visualTitleId: 'benteng_pantang_runtuh',
    name: 'Penjaga Ritme Kehadiran',
    familiarName: 'Badak',
    familiarMeaning: 'Keteguhan menjaga disiplin dan kebersamaan kelas',
    stampTopText: 'PENJAGA RITME KELAS',
    stampBottomText: 'KETEGUHAN & DISIPLIN',
    encouragement:
      'Konsistensimu mendampingi pertemuan demi pertemuan membangun budaya disiplin yang kokoh—lanjutkan ritme hebat ini semester depan!',
  },
  nakhoda_pembelajaran: {
    adminTitleId: 'nakhoda_pembelajaran',
    visualTitleId: 'penjelajah_bertumbuh',
    name: 'Nakhoda Pembelajaran',
    familiarName: 'Penyu',
    familiarMeaning: 'Tenang, bijak, dan konsisten membimbing arah',
    stampTopText: 'NAKHODA PEMBELAJARAN',
    stampBottomText: 'TENANG & MEMBIMBING',
    encouragement:
      'Setiap kelas yang kamu kelola membawa cerita bertumbuh tersendiri—semoga semester berikutnya dipenuhi pencapaian baru yang membanggakan.',
  },
};

function safeCount(targetDb: DatabaseSync, sql: string, ...params: any[]): number {
  const row = targetDb.prepare(sql).get(...params) as { total?: number } | undefined;
  return Number(row?.total ?? 0);
}

/**
 * Membangun ringkasan Wrapped khusus Admin/Pengajar 100% dari data asli database.
 * Menerima opsional `customDb` agar dapat diuji secara terisolasi tanpa menimpa data asli.
 */
export function buildAdminWrappedSnapshot(
  adminProfileId: string,
  customDb?: DatabaseSync
): AdminWrappedSnapshotData | null {
  const targetDb = customDb ?? db;

  const admin = targetDb
    .prepare(`SELECT id, username, full_name FROM profiles WHERE id = ?`)
    .get(adminProfileId) as { id: string; username: string; full_name: string } | undefined;

  if (!admin) return null;

  const nowYear = new Date().getFullYear();

  // 1. Overview (Prodi, Kelas, Mahasiswa & Status)
  const totalPrograms = safeCount(targetDb, `SELECT COUNT(*) AS total FROM study_programs`);
  const totalClasses = safeCount(targetDb, `SELECT COUNT(*) AS total FROM classes`);
  const totalStudents = safeCount(targetDb, `SELECT COUNT(*) AS total FROM students`);

  const statusRows = targetDb
    .prepare(`SELECT status, COUNT(*) AS cnt FROM students GROUP BY status`)
    .all() as Array<{ status: string; cnt: number }>;
  let statusHijau = 0;
  let statusNetral = 0;
  let statusMerah = 0;
  for (const r of statusRows) {
    if (r.status === 'hijau') statusHijau = Number(r.cnt ?? 0);
    else if (r.status === 'netral') statusNetral = Number(r.cnt ?? 0);
    else if (r.status === 'merah') statusMerah = Number(r.cnt ?? 0);
  }

  let overviewHeadline = 'Awal Perjalanan Mengelola Kelas';
  let overviewMessage =
    'Ruang belajar IT AZRIL CLAS siap menyambut langkah berikutnya bersama mahasiswa terbaikmu.';
  if (totalStudents > 0) {
    overviewHeadline = `${totalStudents.toLocaleString('id-ID')} Mahasiswa dalam Bimbinganmu`;
    overviewMessage = `Kamu mengelola ${totalPrograms} program studi dan ${totalClasses} kelas aktif dengan ${statusHijau} mahasiswa berstatus Lulus (Hijau) serta ${statusNetral} mahasiswa Aktif.`;
  }

  // 2. Attendance & Offline Sessions
  const attRows = targetDb
    .prepare(`SELECT status, COUNT(*) AS cnt FROM attendance GROUP BY status`)
    .all() as Array<{ status: string; cnt: number }>;
  let hadir = 0;
  let izin = 0;
  let sakit = 0;
  let alpha = 0;
  for (const r of attRows) {
    if (r.status === 'hadir') hadir = Number(r.cnt ?? 0);
    else if (r.status === 'izin') izin = Number(r.cnt ?? 0);
    else if (r.status === 'sakit') sakit = Number(r.cnt ?? 0);
    else if (r.status === 'alpha') alpha = Number(r.cnt ?? 0);
  }
  const totalRecords = hadir + izin + sakit + alpha;
  const attRate = totalRecords > 0 ? Math.round((hadir / totalRecords) * 100) : 0;

  const meetingsRecorded = safeCount(
    targetDb,
    `SELECT COUNT(DISTINCT (class_id || ':' || attendance_date || ':' || meeting_number)) AS total FROM attendance`
  );
  const offlineSessionsCount = safeCount(
    targetDb,
    `SELECT COUNT(*) AS total FROM offline_attendance_sessions`
  );

  const topClassRow = targetDb
    .prepare(`
      SELECT c.name AS class_name,
             COUNT(*) AS total,
             SUM(CASE WHEN a.status = 'hadir' THEN 1 ELSE 0 END) AS hadir_cnt
      FROM attendance a
      JOIN classes c ON c.id = a.class_id
      GROUP BY a.class_id, c.name
      HAVING COUNT(*) >= 3
      ORDER BY (CAST(hadir_cnt AS REAL) / COUNT(*)) DESC, hadir_cnt DESC
      LIMIT 1
    `)
    .get() as { class_name: string; total: number; hadir_cnt: number } | undefined;

  const topClassName = topClassRow ? String(topClassRow.class_name) : null;
  const topClassRate =
    topClassRow && Number(topClassRow.total) > 0
      ? Math.round((Number(topClassRow.hadir_cnt) / Number(topClassRow.total)) * 100)
      : null;

  let attHeadline = 'Siap Memulai Rekap Kehadiran';
  let attMessage =
    'Begitu absensi mulai dicatat atau diimpor, ritme kehadiran seluruh kelas akan dirangkum di sini.';
  if (totalRecords > 0 && attRate >= 85) {
    attHeadline = 'Budaya Hadir yang Sangat Solid!';
    attMessage = `Rata-rata kehadiran mencapai ${attRate}% dari ${totalRecords.toLocaleString('id-ID')} catatan absensi (${meetingsRecorded} sesi pertemuan)${topClassName ? `, dipimpin kelas ${topClassName} (${topClassRate}%)` : ''}.`;
  } else if (totalRecords > 0) {
    attHeadline = 'Jejak Kehadiran Terdokumentasi Rapi';
    attMessage = `Total ${totalRecords.toLocaleString('id-ID')} catatan absensi dari ${meetingsRecorded} sesi pertemuan telah tersimpan rapi (${attRate}% hadir).`;
  }

  // 3. Assignments & Grading
  const totalAssignments = safeCount(targetDb, `SELECT COUNT(*) AS total FROM assignments`);
  const totalSubmissions = safeCount(targetDb, `SELECT COUNT(*) AS total FROM submissions`);
  const gradedSubmissions = safeCount(
    targetDb,
    `SELECT COUNT(*) AS total FROM submissions WHERE score IS NOT NULL`
  );
  const gradingRate =
    totalSubmissions > 0 ? Math.round((gradedSubmissions / totalSubmissions) * 100) : 0;

  const avgScoreRow = targetDb
    .prepare(`SELECT AVG(score) AS avg_score FROM submissions WHERE score IS NOT NULL`)
    .get() as { avg_score: number | null } | undefined;
  const avgScore =
    avgScoreRow?.avg_score !== null && avgScoreRow?.avg_score !== undefined
      ? Math.round(Number(avgScoreRow.avg_score) * 10) / 10
      : null;

  const popularTaskRow = targetDb
    .prepare(`
      SELECT a.title, COUNT(s.id) AS cnt
      FROM assignments a
      JOIN submissions s ON s.assignment_id = a.id
      GROUP BY a.id, a.title
      ORDER BY cnt DESC, a.created_at DESC
      LIMIT 1
    `)
    .get() as { title: string; cnt: number } | undefined;
  const popularAssignmentTitle = popularTaskRow ? String(popularTaskRow.title) : null;
  const popularAssignmentCount = popularTaskRow ? Number(popularTaskRow.cnt ?? 0) : 0;

  let assignHeadline = 'Siap Merancang Tugas Pertama';
  let assignMessage =
    'Buat tugas kelas untuk melihat antusiasme pengumpulan dan capaian nilai mahasiswa secara utuh.';
  if (totalSubmissions > 0 && gradingRate >= 85) {
    assignHeadline = 'Umpan Balik Cepat & Menyeluruh!';
    assignMessage = `Kamu telah menilai ${gradedSubmissions} dari ${totalSubmissions} kiriman tugas (${gradingRate}%)${avgScore !== null ? ` dengan rata-rata nilai kelas ${avgScore}` : ''}.`;
  } else if (totalSubmissions > 0) {
    assignHeadline = `${totalSubmissions.toLocaleString('id-ID')} Karya Mahasiswa Terkumpul!`;
    assignMessage = `Dari ${totalAssignments} tugas yang kamu terbitkan, ${gradedSubmissions} kiriman telah dinilai (${gradingRate}%)${avgScore !== null ? ` dengan rata-rata nilai ${avgScore}` : ''}.`;
  } else if (totalAssignments > 0) {
    assignHeadline = `${totalAssignments} Tugas Telah Diterbitkan`;
    assignMessage = 'Seluruh tugas sudah menunggu karya terbaik dari para mahasiswa di kelas.';
  }

  // 4. Engagement, Points & Materials
  const ptRows = targetDb
    .prepare(`SELECT source, reference_type, amount FROM point_transactions`)
    .all() as Array<{ source: string; reference_type: string | null; amount: number }>;

  let pointsFromAttendance = 0;
  let pointsFromAssignments = 0;
  let pointsFromActivity = 0;
  let pointsFromBonus = 0;
  for (const pt of ptRows) {
    const amt = Number(pt.amount ?? 0);
    if (
      pt.source === 'attendance' ||
      pt.reference_type === 'attendance' ||
      pt.reference_type === 'attendance_adjust'
    ) {
      pointsFromAttendance += amt;
    } else if (pt.source === 'assignment' || pt.reference_type === 'submission') {
      pointsFromAssignments += amt;
    } else if (['question', 'critical_question', 'discussion'].includes(pt.source)) {
      pointsFromActivity += amt;
    } else {
      pointsFromBonus += amt;
    }
  }
  const totalPointsAwarded =
    pointsFromAttendance + pointsFromAssignments + pointsFromActivity + pointsFromBonus;

  const totalMaterials = safeCount(
    targetDb,
    `SELECT COUNT(*) AS total FROM materials WHERE is_published = 1`
  );
  const materialsCompleted = safeCount(
    targetDb,
    `SELECT COUNT(*) AS total FROM material_progress WHERE status = 'completed'`
  );

  const topStudentRow = targetDb
    .prepare(`
      SELECT s.full_name, c.name AS class_name, s.total_points
      FROM students s
      JOIN classes c ON c.id = s.class_id
      ORDER BY s.total_points DESC, s.full_name ASC
      LIMIT 1
    `)
    .get() as { full_name: string; class_name: string; total_points: number } | undefined;

  const topStudentName = topStudentRow ? String(topStudentRow.full_name) : null;
  const topStudentClass = topStudentRow ? String(topStudentRow.class_name) : null;
  const topStudentPoints = topStudentRow ? Number(topStudentRow.total_points ?? 0) : 0;

  let engHeadline = 'Energi Apresiasi yang Membangun';
  let engMessage =
    'Setiap poin dan materi yang dibagikan menjadi bahan bakar semangat belajar seluruh kelas.';
  if (totalPointsAwarded > 0) {
    engHeadline = `${totalPointsAwarded.toLocaleString('id-ID')} Poin Telah Kamu Apresiasi!`;
    engMessage = `Dari keaktifan, kehadiran, hingga karya tugas, apresiasimu terus menghidupkan ruang belajar${topStudentName && topStudentPoints > 0 ? ` — puncak klasemen saat ini dipegang ${topStudentName} (${topStudentPoints.toLocaleString('id-ID')} poin)` : ''}.`;
  }

  // 5. Operations (Login streaks, Excel imports, Wrapped editions, Audit actions)
  const totalLoginDays = safeCount(
    targetDb,
    `SELECT COALESCE(SUM(total_login_days), 0) AS total FROM login_streaks`
  );
  const bestStreakRow = targetDb
    .prepare(`
      SELECT s.full_name, ls.best_streak
      FROM login_streaks ls
      JOIN students s ON s.id = ls.student_id
      ORDER BY ls.best_streak DESC, ls.current_streak DESC
      LIMIT 1
    `)
    .get() as { full_name: string; best_streak: number } | undefined;
  const bestStudentStreak = bestStreakRow ? Number(bestStreakRow.best_streak ?? 0) : 0;
  const bestStreakStudentName =
    bestStreakRow && bestStudentStreak > 0 ? String(bestStreakRow.full_name) : null;

  const excelImportsCount = safeCount(
    targetDb,
    `SELECT COUNT(*) AS total FROM excel_import_history`
  );
  const wrappedEditionsPublished = safeCount(
    targetDb,
    `SELECT COUNT(*) AS total FROM wrapped_editions`
  );
  const wrappedTotalOpened = safeCount(
    targetDb,
    `SELECT COUNT(*) AS total FROM wrapped_student_snapshots WHERE opened_at IS NOT NULL`
  );
  const auditActionsCount = safeCount(
    targetDb,
    `SELECT COUNT(*) AS total FROM audit_logs WHERE actor_profile_id = ?`,
    adminProfileId
  );

  let opsHeadline = 'Pengelolaan Kelas yang Tertata';
  let opsMessage = `Tercatat ${auditActionsCount.toLocaleString('id-ID')} aksi pengelolaan, ${excelImportsCount} impor Excel, dan ${wrappedEditionsPublished} edisi Wrapped yang telah diterbitkan untuk mahasiswa.`;
  if (wrappedEditionsPublished > 0) {
    opsHeadline = 'Penghubung Cerita & Pencapaian';
    opsMessage = `Kamu telah menerbitkan ${wrappedEditionsPublished} edisi Wrapped (dibuka ${wrappedTotalOpened} kali oleh mahasiswa) serta mencatat ${totalLoginDays.toLocaleString('id-ID')} hari belajar kumulatif.`;
  }

  // 6. Honors (strictly real thresholds)
  const honors: WrappedHonorItem[] = [];
  if (totalRecords > 0 && attRate >= 85) {
    honors.push({
      id: 'att-leader',
      title: 'Penjaga Disiplin Kelas',
      description: 'Tingkat kehadiran mahasiswa terjaga di atas 85%.',
      metric: `${attRate}% Hadir`,
    });
  }
  if (totalSubmissions > 0 && gradingRate >= 80) {
    honors.push({
      id: 'grading-hero',
      title: 'Penilai Responsif',
      description: `Menyelesaikan penilaian ${gradedSubmissions} dari ${totalSubmissions} kiriman tugas.`,
      metric: `${gradingRate}% Dinilai`,
    });
  }
  if (pointsFromActivity >= 20) {
    honors.push({
      id: 'discussion-spark',
      title: 'Pemantik Dialog Aktif',
      description: 'Mengapresiasi diskusi & pertanyaan kritis mahasiswa di kelas.',
      metric: `+${pointsFromActivity} Poin`,
    });
  }
  if (wrappedEditionsPublished > 0) {
    honors.push({
      id: 'wrapped-publisher',
      title: 'Peraya Pencapaian Mahasiswa',
      description: `Menerbitkan buku Wrapped personal untuk mengapresiasi perjalanan kelas.`,
      metric: `${wrappedEditionsPublished} Edisi`,
    });
  }
  if (totalMaterials >= 1) {
    honors.push({
      id: 'material-builder',
      title: 'Penyedia Sumber Belajar',
      description: `Membagikan ${totalMaterials} materi terstruktur bagi seluruh kelas.`,
      metric: `${materialsCompleted} Selesai`,
    });
  }
  if (excelImportsCount >= 1) {
    honors.push({
      id: 'data-curator',
      title: 'Kurator Data Rapi',
      description: 'Memanfaatkan impor Excel untuk menjaga data tetap akurat.',
      metric: `${excelImportsCount} Impor`,
    });
  }
  if (honors.length === 0) {
    honors.push({
      id: 'mentor-ready',
      title: 'Langkah Awal Pengajar',
      description: 'Seluruh ruang kelas IT AZRIL CLAS sudah siap digunakan dan bertumbuh.',
      metric: `${totalClasses} Kelas`,
    });
    honors.push({
      id: 'open-chapter',
      title: 'Babak Baru Menanti',
      description: 'Setiap pertemuan, tugas, dan apresiasi berikutnya akan tercatat otomatis di sini.',
      metric: `${totalStudents} Mhs`,
    });
  }

  // 7. Determine single Admin Semester Title (real data, positive & honest)
  const candidates: Array<{
    key: AdminWrappedTitleId;
    score: number;
    metric: string;
    reason: string;
  }> = [];

  if (totalAssignments + totalMaterials >= 3) {
    candidates.push({
      key: 'arsitek_kelas',
      score: (totalAssignments * 2 + totalMaterials * 1.5) * 1.0,
      metric: `${totalAssignments} Tugas · ${totalMaterials} Materi`,
      reason: `Sepanjang periode ini kamu merancang ${totalAssignments} tugas dan memublikasikan ${totalMaterials} materi terstruktur untuk ${totalClasses} kelas aktif. Fondasi belajar yang rapi membuat perjalanan mahasiswa menjadi jauh lebih terarah.`,
    });
  }

  if (gradedSubmissions >= 3 && gradingRate >= 75) {
    candidates.push({
      key: 'penilai_berdedikasi',
      score: gradingRate * 0.6 + gradedSubmissions * 2.5,
      metric: `${gradingRate}% Kiriman Dinilai`,
      reason: `Kamu telah memeriksa dan menilai ${gradedSubmissions} dari ${totalSubmissions} karya mahasiswa (${gradingRate}%)${avgScore !== null ? ` dengan rata-rata nilai ${avgScore}` : ''}. Ketekunan memberi umpan balik seperti ini sangat berarti bagi perkembangan kelas.`,
    });
  }

  if (pointsFromActivity >= 20 || totalPointsAwarded >= 300) {
    candidates.push({
      key: 'penggerak_semangat',
      score: pointsFromActivity * 1.6 + totalPointsAwarded * 0.04,
      metric: `${totalPointsAwarded.toLocaleString('id-ID')} Poin Disalurkan`,
      reason: `Total ${totalPointsAwarded.toLocaleString('id-ID')} poin akademik telah kamu bagikan, termasuk +${pointsFromActivity.toLocaleString('id-ID')} poin khusus dari diskusi dan tanya jawab. Budaya apresiasi ini mendorong mahasiswa lebih aktif berpartisipasi.`,
    });
  }

  if (totalRecords >= 10 && attRate >= 85) {
    candidates.push({
      key: 'penjaga_ritme',
      score: attRate * 0.7 + meetingsRecorded * 3,
      metric: `${attRate}% Kehadiran · ${meetingsRecorded} Sesi`,
      reason: `Kamu menjaga ritme kelas tetap konsisten dengan ${attRate}% tingkat kehadiran dari ${totalRecords.toLocaleString('id-ID')} catatan absensi (${meetingsRecorded} sesi pertemuan). Kedisiplinan bersama ini adalah cerminan kepemimpinan kelas yang hangat.`,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[0];
  const cfg = ADMIN_TITLE_CATALOG[chosen ? chosen.key : 'nakhoda_pembelajaran'];

  const fallbackReason =
    totalStudents > 0
      ? `Kamu mendampingi ${totalStudents.toLocaleString('id-ID')} mahasiswa di ${totalClasses} kelas dengan ${totalRecords.toLocaleString('id-ID')} catatan kehadiran dan ${totalSubmissions.toLocaleString('id-ID')} pengumpulan tugas. Setiap langkah pengelolaanmu membangun ruang belajar yang semakin matang.`
      : `Seluruh infrastruktur kelas di IT AZRIL CLAS sudah siap kamu arahkan. Begitu aktivitas belajar, absensi, dan tugas berjalan, setiap pencapaian pengajaranmu akan dirangkum utuh di halaman ini.`;

  const semesterTitle: WrappedSemesterTitle = {
    id: cfg.visualTitleId,
    name: cfg.name,
    familiarName: cfg.familiarName,
    familiarMeaning: cfg.familiarMeaning,
    stampTopText: cfg.stampTopText,
    stampBottomText: cfg.stampBottomText,
    reasonText: chosen ? chosen.reason : fallbackReason,
    encouragement: cfg.encouragement,
    standoutScore: chosen ? Math.round(chosen.score * 10) / 10 : 0,
    highlightMetric: chosen
      ? chosen.metric
      : `${totalClasses} Kelas · ${totalStudents} Mahasiswa`,
  };

  return {
    editionTitle: `Wrapped Pengajar ${nowYear}`,
    periodLabel: 'Kilas Balik Mengajar & Mengelola Kelas',
    generatedAt: new Date().toISOString(),
    admin: {
      id: String(admin.id),
      fullName: String(admin.full_name),
      username: String(admin.username),
    },
    overview: {
      totalPrograms,
      totalClasses,
      totalStudents,
      statusHijau,
      statusNetral,
      statusMerah,
      headline: overviewHeadline,
      message: overviewMessage,
    },
    attendance: {
      totalRecords,
      hadir,
      izin,
      sakit,
      alpha,
      rate: attRate,
      meetingsRecorded,
      offlineSessionsCount,
      topClassName,
      topClassRate,
      headline: attHeadline,
      message: attMessage,
    },
    assignments: {
      totalAssignments,
      totalSubmissions,
      gradedSubmissions,
      gradingRate,
      avgScore,
      popularAssignmentTitle,
      popularAssignmentCount,
      headline: assignHeadline,
      message: assignMessage,
    },
    engagement: {
      totalPointsAwarded,
      pointsFromAttendance,
      pointsFromAssignments,
      pointsFromActivity,
      pointsFromBonus,
      totalMaterials,
      materialsCompleted,
      topStudentName,
      topStudentClass,
      topStudentPoints,
      headline: engHeadline,
      message: engMessage,
    },
    operations: {
      totalLoginDays,
      bestStudentStreak,
      bestStreakStudentName,
      excelImportsCount,
      wrappedEditionsPublished,
      wrappedTotalOpened,
      auditActionsCount,
      headline: opsHeadline,
      message: opsMessage,
    },
    honors: honors.slice(0, 4),
    closingQuote:
      '“Terima kasih telah membimbing, mengapresiasi, dan menumbuhkan setiap potensi di IT AZRIL CLAS.”',
    semesterTitle,
  };
}
