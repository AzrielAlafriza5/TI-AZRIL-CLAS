import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { db, hashPasswordSync, withTransaction } from './db.ts';
import {
  type AuthedRequest,
  createNotification,
  getJakartaDateString,
  getJakartaDateTimeString,
  getSystemSettings,
  logAudit,
  recalculateStudentTotals,
  requireAdmin,
  requireAuth,
} from './auth.ts';
import {
  normalizeStudentNameKey,
  normalizeStudentNimKey,
  parseStudentExcelBuffer,
  resolveHesTargetAssignment,
} from './excel-student-import.ts';
import {
  addDaysToIsoDate as addDaysIso,
  parseAttendanceExcelBuffer,
} from './excel-attendance-import.ts';
import {
  EXPORT_DATASET_KEYS,
  type ExportDatasetKey,
  buildExportExcelBuffer,
  buildExportFileBaseName,
  getExportDatasetCounts,
  normalizeExportFilters,
  queryExportDatasets,
} from './export-data.ts';
import {
  buildWrappedSnapshotForStudent,
  computeSemesterTitlesForCohort,
} from './wrapped.ts';
import { buildAdminWrappedSnapshot } from './admin-wrapped.ts';
import type { AttendanceStatus, StudentStatus } from '../src/types/index.ts';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function getPeriodCutoff(period: string): string | null {
  const now = new Date();
  if (period === '7d') {
    return new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  }
  if (period === '30d') {
    return new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  }
  if (period === '90d') {
    return new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
  }
  return null;
}

// ---------------------------------------------------------------------------
// DASHBOARD ANALYTICS
// ---------------------------------------------------------------------------
adminRouter.get('/dashboard', (req, res) => {
  const studyProgramId = String(req.query.studyProgramId ?? '').trim();
  const classId = String(req.query.classId ?? '').trim();
  const period = String(req.query.period ?? '30d').trim();
  const cutoffDate = getPeriodCutoff(period);

  const studentFilters: string[] = [];
  const studentParams: Array<string | number | null> = [];
  if (studyProgramId) {
    studentFilters.push('s.study_program_id = ?');
    studentParams.push(studyProgramId);
  }
  if (classId) {
    studentFilters.push('s.class_id = ?');
    studentParams.push(classId);
  }
  const whereStudent = studentFilters.length ? `WHERE ${studentFilters.join(' AND ')}` : '';

  const totalStudents = Number(
    (db.prepare(`SELECT COUNT(*) AS c FROM students s ${whereStudent}`).get(...studentParams) as { c: number }).c
  );
  const totalPrograms = Number(
    (db.prepare(`SELECT COUNT(*) AS c FROM study_programs`).get() as { c: number }).c
  );
  const totalClasses = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM classes ${studyProgramId ? 'WHERE study_program_id = ?' : ''}`
        )
        .get(...(studyProgramId ? [studyProgramId] : [])) as { c: number }
    ).c
  );

  const statusCountsRaw = db
    .prepare(`SELECT s.status, COUNT(*) AS c FROM students s ${whereStudent} GROUP BY s.status`)
    .all(...studentParams) as Array<{ status: StudentStatus; c: number }>;
  const statusCounts = { hijau: 0, netral: 0, merah: 0 };
  for (const row of statusCountsRaw) {
    statusCounts[row.status] = Number(row.c);
  }

  const assignmentCountRow = classId
    ? (db
        .prepare(`SELECT COUNT(DISTINCT assignment_id) AS c FROM assignment_targets WHERE class_id = ?`)
        .get(classId) as { c: number })
    : studyProgramId
      ? (db
          .prepare(`SELECT COUNT(DISTINCT assignment_id) AS c FROM assignment_targets WHERE study_program_id = ?`)
          .get(studyProgramId) as { c: number })
      : (db.prepare(`SELECT COUNT(*) AS c FROM assignments`).get() as { c: number });
  const totalAssignments = Number(assignmentCountRow.c);

  const subFilters: string[] = [...studentFilters];
  const subParams: Array<string | number | null> = [...studentParams];
  if (cutoffDate) {
    subFilters.push(`date(sub.submitted_at) >= ?`);
    subParams.push(cutoffDate);
  }
  const whereSub = subFilters.length ? `WHERE ${subFilters.join(' AND ')}` : '';
  const totalSubmissions = Number(
    (
      db
        .prepare(`
          SELECT COUNT(*) AS c
          FROM submissions sub
          JOIN students s ON s.id = sub.student_id
          ${whereSub}
        `)
        .get(...subParams) as { c: number }
    ).c
  );

  const missingAssignmentsRow = db
    .prepare(`
      SELECT
        COUNT(DISTINCT s.id) AS student_count,
        COUNT(*) AS slot_count
      FROM students s
      JOIN assignment_targets at ON at.class_id = s.class_id
      LEFT JOIN submissions sub ON sub.assignment_id = at.assignment_id AND sub.student_id = s.id
      WHERE sub.id IS NULL
      ${studentFilters.length ? `AND ${studentFilters.join(' AND ')}` : ''}
    `)
    .get(...studentParams) as { student_count: number; slot_count: number };

  const studentsWithMissingAssignments = Number(missingAssignmentsRow?.student_count ?? 0);
  const totalMissingSubmissions = Number(missingAssignmentsRow?.slot_count ?? 0);

  // Totals for Points, EXP, Streaks
  const aggRow = db
    .prepare(`
      SELECT
        COALESCE(SUM(s.total_points), 0) AS sum_points,
        COALESCE(SUM(s.total_exp), 0) AS sum_exp,
        COALESCE(AVG(COALESCE(ls.current_streak, 0)), 0) AS avg_streak,
        COALESCE(MAX(COALESCE(ls.current_streak, 0)), 0) AS max_streak
      FROM students s
      LEFT JOIN login_streaks ls ON ls.student_id = s.id
      ${whereStudent}
    `)
    .get(...studentParams) as {
    sum_points: number;
    sum_exp: number;
    avg_streak: number;
    max_streak: number;
  };

  const todayJakarta = getJakartaDateString();
  const activeTodayRow = db
    .prepare(`
      SELECT COUNT(DISTINCT lh.student_id) AS c
      FROM login_history lh
      JOIN students s ON s.id = lh.student_id
      ${whereStudent ? `${whereStudent} AND` : 'WHERE'} lh.login_date = ?
    `)
    .get(...studentParams, todayJakarta) as { c: number };

  // Attendance stats
  const attFilters: string[] = [...studentFilters];
  const attParams: Array<string | number | null> = [...studentParams];
  if (cutoffDate) {
    attFilters.push(`a.attendance_date >= ?`);
    attParams.push(cutoffDate);
  }
  const whereAtt = attFilters.length ? `WHERE ${attFilters.join(' AND ')}` : '';
  const attSummaryRows = db
    .prepare(`
      SELECT a.status, COUNT(*) AS c
      FROM attendance a
      JOIN students s ON s.id = a.student_id
      ${whereAtt}
      GROUP BY a.status
    `)
    .all(...attParams) as Array<{ status: AttendanceStatus; c: number }>;
  const attendanceStats = { hadir: 0, izin: 0, sakit: 0, alpha: 0, total: 0, rate: 0 };
  for (const r of attSummaryRows) {
    attendanceStats[r.status] = Number(r.c);
    attendanceStats.total += Number(r.c);
  }
  attendanceStats.rate =
    attendanceStats.total > 0 ? Math.round((attendanceStats.hadir / attendanceStats.total) * 100) : 0;

  // Top Leaders (Points, EXP, Consistency)
  const topPoints = db
    .prepare(`
      SELECT s.id, s.nim, s.full_name, s.total_points, c.name AS class_name
      FROM students s
      JOIN classes c ON c.id = s.class_id
      ${whereStudent}
      ORDER BY s.total_points DESC, s.full_name ASC
      LIMIT 1
    `)
    .get(...studentParams) ?? null;

  const topExp = db
    .prepare(`
      SELECT s.id, s.nim, s.full_name, s.total_exp, s.current_level, c.name AS class_name
      FROM students s
      JOIN classes c ON c.id = s.class_id
      ${whereStudent}
      ORDER BY s.total_exp DESC, s.full_name ASC
      LIMIT 1
    `)
    .get(...studentParams) ?? null;

  const topStreak = db
    .prepare(`
      SELECT s.id, s.nim, s.full_name, COALESCE(ls.current_streak, 0) AS current_streak,
             COALESCE(ls.best_streak, 0) AS best_streak, c.name AS class_name
      FROM students s
      JOIN classes c ON c.id = s.class_id
      LEFT JOIN login_streaks ls ON ls.student_id = s.id
      ${whereStudent}
      ORDER BY COALESCE(ls.current_streak, 0) DESC, COALESCE(ls.best_streak, 0) DESC
      LIMIT 1
    `)
    .get(...studentParams) ?? null;

  // Chart 1: Points Progress by date
  const ptFilters: string[] = [...studentFilters];
  const ptParams: Array<string | number | null> = [...studentParams];
  if (cutoffDate) {
    ptFilters.push(`date(pt.created_at) >= ?`);
    ptParams.push(cutoffDate);
  }
  const wherePt = ptFilters.length ? `WHERE ${ptFilters.join(' AND ')}` : '';
  const pointsChart = db
    .prepare(`
      SELECT date(pt.created_at) AS date, SUM(pt.amount) AS points
      FROM point_transactions pt
      JOIN students s ON s.id = pt.student_id
      ${wherePt}
      GROUP BY date(pt.created_at)
      ORDER BY date ASC
      LIMIT 30
    `)
    .all(...ptParams);

  // Chart 2: Attendance by date
  const attendanceChart = db
    .prepare(`
      SELECT a.attendance_date AS date,
             SUM(CASE WHEN a.status = 'hadir' THEN 1 ELSE 0 END) AS hadir,
             SUM(CASE WHEN a.status = 'izin' THEN 1 ELSE 0 END) AS izin,
             SUM(CASE WHEN a.status = 'sakit' THEN 1 ELSE 0 END) AS sakit,
             SUM(CASE WHEN a.status = 'alpha' THEN 1 ELSE 0 END) AS alpha
      FROM attendance a
      JOIN students s ON s.id = a.student_id
      ${whereAtt}
      GROUP BY a.attendance_date
      ORDER BY a.attendance_date ASC
      LIMIT 20
    `)
    .all(...attParams);

  // Chart 3: Assignment Submissions by assignment
  const submissionChart = db
    .prepare(`
      SELECT a.title AS name,
             SUM(CASE WHEN sub.status IN ('submitted', 'graded') THEN 1 ELSE 0 END) AS tepat_waktu,
             SUM(CASE WHEN sub.status = 'late' THEN 1 ELSE 0 END) AS terlambat,
             SUM(CASE WHEN sub.status = 'revision' THEN 1 ELSE 0 END) AS revisi
      FROM assignments a
      LEFT JOIN submissions sub ON sub.assignment_id = a.id
      LEFT JOIN students s ON s.id = sub.student_id
      ${whereStudent}
      GROUP BY a.id
      ORDER BY a.created_at DESC
      LIMIT 8
    `)
    .all(...studentParams);

  // Chart 4: Student Activity (daily logins + submissions + material completions)
  const lhFilters: string[] = [...studentFilters];
  const lhParams: Array<string | number | null> = [...studentParams];
  if (cutoffDate) {
    lhFilters.push(`lh.login_date >= ?`);
    lhParams.push(cutoffDate);
  }
  const whereLh = lhFilters.length ? `WHERE ${lhFilters.join(' AND ')}` : '';
  const activityChart = db
    .prepare(`
      SELECT lh.login_date AS date, COUNT(*) AS logins
      FROM login_history lh
      JOIN students s ON s.id = lh.student_id
      ${whereLh}
      GROUP BY lh.login_date
      ORDER BY lh.login_date ASC
      LIMIT 30
    `)
    .all(...lhParams);

  // Chart 5: Streak Distribution
  const streakDistribution = db
    .prepare(`
      SELECT
        CASE
          WHEN COALESCE(ls.current_streak, 0) = 0 THEN '0 Hari'
          WHEN ls.current_streak BETWEEN 1 AND 3 THEN '1-3 Hari'
          WHEN ls.current_streak BETWEEN 4 AND 7 THEN '4-7 Hari'
          WHEN ls.current_streak BETWEEN 8 AND 14 THEN '8-14 Hari'
          ELSE '15+ Hari'
        END AS bucket,
        COUNT(*) AS count
      FROM students s
      LEFT JOIN login_streaks ls ON ls.student_id = s.id
      ${whereStudent}
      GROUP BY bucket
    `)
    .all(...studentParams);

  res.json({
    kpis: {
      totalStudents,
      totalPrograms,
      totalClasses,
      statusCounts,
      totalAssignments,
      totalSubmissions,
      studentsWithMissingAssignments,
      totalMissingSubmissions,
      attendanceStats,
      totalPoints: Number(aggRow.sum_points),
      totalExp: Number(aggRow.sum_exp),
      avgStreak: Math.round(Number(aggRow.avg_streak) * 10) / 10,
      maxStreak: Number(aggRow.max_streak),
      activeToday: Number(activeTodayRow?.c ?? 0),
    },
    leaders: {
      topPoints,
      topExp,
      topStreak,
    },
    charts: {
      pointsChart,
      attendanceChart,
      submissionChart,
      activityChart,
      streakDistribution,
    },
  });
});

// ---------------------------------------------------------------------------
// STUDY PROGRAMS & CLASSES
// ---------------------------------------------------------------------------
adminRouter.get('/study-programs', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT sp.*,
        (SELECT COUNT(*) FROM classes c WHERE c.study_program_id = sp.id) AS class_count,
        (SELECT COUNT(*) FROM students s WHERE s.study_program_id = sp.id) AS student_count
      FROM study_programs sp
      ORDER BY sp.name ASC
    `)
    .all();
  res.json({ programs: rows });
});

adminRouter.post('/study-programs', (req: AuthedRequest, res) => {
  const code = String(req.body?.code ?? '').trim().toUpperCase();
  const name = String(req.body?.name ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  if (!code || !name) {
    res.status(400).json({ error: 'Kode dan nama program studi wajib diisi.' });
    return;
  }
  const id = crypto.randomUUID();
  try {
    db.prepare(`
      INSERT INTO study_programs (id, code, name, description)
      VALUES (?, ?, ?, ?)
    `).run(id, code, name, description);
    logAudit(req.auth!.profileId, 'CREATE_STUDY_PROGRAM', 'study_program', id, { code, name });
    res.status(201).json({ id, code, name, description });
  } catch {
    res.status(409).json({ error: 'Kode program studi sudah digunakan.' });
  }
});

adminRouter.patch('/study-programs/:id', (req: AuthedRequest, res) => {
  const code = String(req.body?.code ?? '').trim().toUpperCase();
  const name = String(req.body?.name ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  if (!code || !name) {
    res.status(400).json({ error: 'Kode dan nama program studi wajib diisi.' });
    return;
  }
  try {
    const info = db
      .prepare(`
        UPDATE study_programs
        SET code = ?, name = ?, description = ?, updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(code, name, description, req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Program studi tidak ditemukan.' });
      return;
    }
    logAudit(req.auth!.profileId, 'UPDATE_STUDY_PROGRAM', 'study_program', req.params.id, { code, name });
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Kode program studi sudah digunakan.' });
  }
});

adminRouter.delete('/study-programs/:id', (req: AuthedRequest, res) => {
  const hasClasses = db
    .prepare(`SELECT id FROM classes WHERE study_program_id = ? LIMIT 1`)
    .get(req.params.id);
  if (hasClasses) {
    res.status(400).json({ error: 'Tidak dapat menghapus program studi yang masih memiliki kelas aktif.' });
    return;
  }
  db.prepare(`DELETE FROM study_programs WHERE id = ?`).run(req.params.id);
  logAudit(req.auth!.profileId, 'DELETE_STUDY_PROGRAM', 'study_program', req.params.id);
  res.json({ ok: true });
});

adminRouter.get('/classes', (req, res) => {
  const studyProgramId = String(req.query.studyProgramId ?? '').trim();
  const where = studyProgramId ? 'WHERE c.study_program_id = ?' : '';
  const rows = db
    .prepare(`
      SELECT c.*, sp.name AS study_program_name, sp.code AS study_program_code,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count
      FROM classes c
      JOIN study_programs sp ON sp.id = c.study_program_id
      ${where}
      ORDER BY sp.name ASC, c.name ASC
    `)
    .all(...(studyProgramId ? [studyProgramId] : []));
  res.json({ classes: rows });
});

adminRouter.post('/classes', (req: AuthedRequest, res) => {
  const studyProgramId = String(req.body?.study_program_id ?? '').trim();
  const name = String(req.body?.name ?? '').trim();
  const academicYear = String(req.body?.academic_year ?? '2026/2027').trim();
  const description = String(req.body?.description ?? '').trim();
  if (!studyProgramId || !name) {
    res.status(400).json({ error: 'Program studi dan nama kelas wajib diisi.' });
    return;
  }
  const id = crypto.randomUUID();
  try {
    db.prepare(`
      INSERT INTO classes (id, study_program_id, name, academic_year, description)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, studyProgramId, name, academicYear, description);
    logAudit(req.auth!.profileId, 'CREATE_CLASS', 'class', id, { name, studyProgramId });
    res.status(201).json({ id, study_program_id: studyProgramId, name, academic_year: academicYear, description });
  } catch {
    res.status(409).json({ error: 'Kelas dengan nama tersebut sudah ada pada program studi ini.' });
  }
});

adminRouter.patch('/classes/:id', (req: AuthedRequest, res) => {
  const studyProgramId = String(req.body?.study_program_id ?? '').trim();
  const name = String(req.body?.name ?? '').trim();
  const academicYear = String(req.body?.academic_year ?? '2026/2027').trim();
  const description = String(req.body?.description ?? '').trim();
  if (!studyProgramId || !name) {
    res.status(400).json({ error: 'Program studi dan nama kelas wajib diisi.' });
    return;
  }
  try {
    db.prepare(`
      UPDATE classes
      SET study_program_id = ?, name = ?, academic_year = ?, description = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(studyProgramId, name, academicYear, description, req.params.id);
    logAudit(req.auth!.profileId, 'UPDATE_CLASS', 'class', req.params.id, { name });
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Nama kelas sudah ada pada program studi tersebut.' });
  }
});

adminRouter.delete('/classes/:id', (req: AuthedRequest, res) => {
  const hasStudents = db.prepare(`SELECT id FROM students WHERE class_id = ? LIMIT 1`).get(req.params.id);
  if (hasStudents) {
    res.status(400).json({ error: 'Tidak dapat menghapus kelas yang masih memiliki mahasiswa.' });
    return;
  }
  db.prepare(`DELETE FROM classes WHERE id = ?`).run(req.params.id);
  logAudit(req.auth!.profileId, 'DELETE_CLASS', 'class', req.params.id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// STUDENTS MANAGEMENT
// ---------------------------------------------------------------------------
adminRouter.get('/students', (req, res) => {
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const studyProgramId = String(req.query.studyProgramId ?? '').trim();
  const classId = String(req.query.classId ?? '').trim();
  const status = String(req.query.status ?? '').trim();
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 15)));
  const offset = (page - 1) * limit;

  const filters: string[] = [];
  const params: Array<string | number | null> = [];

  if (search) {
    filters.push(`(LOWER(s.full_name) LIKE ? OR LOWER(s.nim) LIKE ?)`);
    params.push(`%${search}%`, `%${search}%`);
  }
  if (studyProgramId) {
    filters.push(`s.study_program_id = ?`);
    params.push(studyProgramId);
  }
  if (classId) {
    filters.push(`s.class_id = ?`);
    params.push(classId);
  }
  if (status && ['hijau', 'netral', 'merah'].includes(status)) {
    filters.push(`s.status = ?`);
    params.push(status);
  }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const totalRow = db
    .prepare(`SELECT COUNT(*) AS c FROM students s ${where}`)
    .get(...params) as { c: number };

  const rows = db
    .prepare(`
      SELECT s.*, sp.name AS study_program_name, sp.code AS study_program_code,
             c.name AS class_name,
             COALESCE(ls.current_streak, 0) AS current_streak,
             COALESCE(ls.best_streak, 0) AS best_streak,
             COALESCE(ls.total_login_days, 0) AS total_login_days,
             ls.last_login_date
      FROM students s
      JOIN study_programs sp ON sp.id = s.study_program_id
      JOIN classes c ON c.id = s.class_id
      LEFT JOIN login_streaks ls ON ls.student_id = s.id
      ${where}
      ORDER BY s.created_at DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  res.json({
    students: rows,
    pagination: {
      page,
      limit,
      total: Number(totalRow.c),
      totalPages: Math.max(1, Math.ceil(Number(totalRow.c) / limit)),
    },
  });
});

adminRouter.post('/students', (req: AuthedRequest, res) => {
  const fullName = String(req.body?.full_name ?? '').trim();
  const nim = String(req.body?.nim ?? '').trim();
  const studyProgramId = String(req.body?.study_program_id ?? '').trim();
  const classId = String(req.body?.class_id ?? '').trim();
  const rawStatus = String(req.body?.status ?? 'netral').trim();
  const status = (['netral', 'hijau', 'merah'].includes(rawStatus) ? rawStatus : '') as
    | 'netral'
    | 'hijau'
    | 'merah'
    | '';

  if (!fullName || !nim || !studyProgramId || !classId) {
    res.status(400).json({ error: 'Nama lengkap, NIM, program studi, dan kelas wajib diisi.' });
    return;
  }

  if (!status) {
    res.status(400).json({ error: 'Status mahasiswa harus Aktif (netral), Lulus (hijau), atau AFK (merah).' });
    return;
  }

  const classObj = db
    .prepare(`SELECT id, study_program_id FROM classes WHERE id = ?`)
    .get(classId) as { id: string; study_program_id: string } | undefined;
  if (!classObj || classObj.study_program_id !== studyProgramId) {
    res.status(400).json({ error: 'Kelas tidak valid untuk program studi yang dipilih.' });
    return;
  }

  const profileId = crypto.randomUUID();
  const studentId = crypto.randomUUID();
  // Username = NIM, Initial Password = NIM (hashed cleanly with scrypt)
  const passwordHash = hashPasswordSync(nim);

  try {
    withTransaction(() => {
      db.prepare(`
        INSERT INTO profiles (id, username, full_name, email, password_hash, role)
        VALUES (?, ?, ?, NULL, ?, 'student')
      `).run(profileId, nim, fullName, passwordHash);

      db.prepare(`
        INSERT INTO students (id, profile_id, nim, full_name, study_program_id, class_id, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(studentId, profileId, nim, fullName, studyProgramId, classId, status);

      db.prepare(`
        INSERT INTO login_streaks (id, student_id, current_streak, best_streak, total_login_days)
        VALUES (?, ?, 0, 0, 0)
      `).run(crypto.randomUUID(), studentId);

      if (status !== 'netral') {
        db.prepare(`
          INSERT INTO student_status_history (id, student_id, previous_status, new_status, reason, source, changed_by)
          VALUES (?, ?, 'netral', ?, 'Label status awal saat pendaftaran akun mahasiswa', 'manual', ?)
        `).run(crypto.randomUUID(), studentId, status, req.auth!.profileId);
      }

      logAudit(req.auth!.profileId, 'CREATE_STUDENT', 'student', studentId, { nim, fullName, classId, status });
    });

    res.status(201).json({
      id: studentId,
      profile_id: profileId,
      nim,
      full_name: fullName,
      status,
      initial_credentials: { username: nim, initial_password_hint: 'Sama dengan NIM' },
    });
  } catch {
    res.status(409).json({ error: `NIM "${nim}" sudah terdaftar dalam sistem.` });
  }
});

adminRouter.get('/students/:id', (req, res) => {
  const student = db
    .prepare(`
      SELECT s.*, sp.name AS study_program_name, sp.code AS study_program_code,
             c.name AS class_name,
             COALESCE(ls.current_streak, 0) AS current_streak,
             COALESCE(ls.best_streak, 0) AS best_streak,
             COALESCE(ls.total_login_days, 0) AS total_login_days,
             ls.last_login_date
      FROM students s
      JOIN study_programs sp ON sp.id = s.study_program_id
      JOIN classes c ON c.id = s.class_id
      LEFT JOIN login_streaks ls ON ls.student_id = s.id
      WHERE s.id = ?
    `)
    .get(req.params.id);

  if (!student) {
    res.status(404).json({ error: 'Mahasiswa tidak ditemukan.' });
    return;
  }

  const points = db
    .prepare(`
      SELECT pt.*, p.full_name AS admin_name
      FROM point_transactions pt
      LEFT JOIN profiles p ON p.id = pt.admin_id
      WHERE pt.student_id = ?
      ORDER BY pt.created_at DESC
    `)
    .all(req.params.id);

  const exp = db
    .prepare(`
      SELECT * FROM exp_transactions
      WHERE student_id = ?
      ORDER BY created_at DESC
    `)
    .all(req.params.id);

  const attendance = db
    .prepare(`
      SELECT a.*, c.name AS class_name
      FROM attendance a
      JOIN classes c ON c.id = a.class_id
      WHERE a.student_id = ?
      ORDER BY a.attendance_date DESC, a.meeting_number DESC
    `)
    .all(req.params.id);

  const submissions = db
    .prepare(`
      SELECT sub.*, a.title AS assignment_title, a.deadline, a.max_points
      FROM submissions sub
      JOIN assignments a ON a.id = sub.assignment_id
      WHERE sub.student_id = ?
      ORDER BY sub.submitted_at DESC
    `)
    .all(req.params.id);

  const loginHistory = db
    .prepare(`
      SELECT * FROM login_history
      WHERE student_id = ?
      ORDER BY login_date DESC
      LIMIT 60
    `)
    .all(req.params.id);

  const statusHistory = db
    .prepare(`
      SELECT ssh.*, p.full_name AS changed_by_name
      FROM student_status_history ssh
      LEFT JOIN profiles p ON p.id = ssh.changed_by
      WHERE ssh.student_id = ?
      ORDER BY ssh.created_at DESC
    `)
    .all(req.params.id);

  res.json({
    student,
    points,
    exp,
    attendance,
    submissions,
    loginHistory,
    statusHistory,
  });
});

adminRouter.patch('/students/:id', (req: AuthedRequest, res) => {
  const student = db.prepare(`SELECT * FROM students WHERE id = ?`).get(req.params.id) as
    | { id: string; profile_id: string; nim: string; full_name: string; study_program_id: string; class_id: string; status: 'netral' | 'hijau' | 'merah' }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Mahasiswa tidak ditemukan.' });
    return;
  }

  const fullName = String(req.body?.full_name ?? student.full_name).trim();
  const nim = String(req.body?.nim ?? student.nim).trim();
  const studyProgramId = String(req.body?.study_program_id ?? student.study_program_id).trim();
  const classId = String(req.body?.class_id ?? student.class_id).trim();
  const rawStatus = req.body?.status !== undefined ? String(req.body.status).trim() : student.status;
  const status = (['netral', 'hijau', 'merah'].includes(rawStatus) ? rawStatus : '') as
    | 'netral'
    | 'hijau'
    | 'merah'
    | '';

  if (!fullName || !nim) {
    res.status(400).json({ error: 'Nama dan NIM tidak boleh kosong.' });
    return;
  }

  if (!status) {
    res.status(400).json({ error: 'Status mahasiswa tidak valid.' });
    return;
  }

  const classObj = db
    .prepare(`SELECT id, study_program_id FROM classes WHERE id = ?`)
    .get(classId) as { id: string; study_program_id: string } | undefined;
  if (!classObj || classObj.study_program_id !== studyProgramId) {
    res.status(400).json({ error: 'Kelas tidak valid untuk program studi yang dipilih.' });
    return;
  }

  try {
    withTransaction(() => {
      db.prepare(`
        UPDATE profiles SET username = ?, full_name = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nim, fullName, student.profile_id);

      db.prepare(`
        UPDATE students
        SET nim = ?, full_name = ?, study_program_id = ?, class_id = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nim, fullName, studyProgramId, classId, status, student.id);

      if (status !== student.status) {
        db.prepare(`
          INSERT INTO student_status_history (id, student_id, previous_status, new_status, reason, source, changed_by)
          VALUES (?, ?, ?, ?, 'Diperbarui dari form edit biodata mahasiswa', 'manual', ?)
        `).run(crypto.randomUUID(), student.id, student.status, status, req.auth!.profileId);
      }

      logAudit(req.auth!.profileId, 'UPDATE_STUDENT', 'student', student.id, { nim, fullName, classId, status });
    });
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'NIM sudah digunakan oleh mahasiswa lain.' });
  }
});

adminRouter.delete('/students/:id', (req: AuthedRequest, res) => {
  const student = db.prepare(`SELECT profile_id, nim, full_name FROM students WHERE id = ?`).get(req.params.id) as
    | { profile_id: string; nim: string; full_name: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Mahasiswa tidak ditemukan.' });
    return;
  }
  db.prepare(`DELETE FROM profiles WHERE id = ?`).run(student.profile_id);
  logAudit(req.auth!.profileId, 'DELETE_STUDENT', 'student', req.params.id, { nim: student.nim, name: student.full_name });
  res.json({ ok: true });
});

adminRouter.post('/students/:id/reset-password', (req: AuthedRequest, res) => {
  const student = db
    .prepare(`SELECT id, profile_id, nim, full_name FROM students WHERE id = ?`)
    .get(req.params.id) as { id: string; profile_id: string; nim: string; full_name: string } | undefined;
  if (!student) {
    res.status(404).json({ error: 'Mahasiswa tidak ditemukan.' });
    return;
  }

  const customPassword = String(req.body?.new_password ?? '').trim();
  const targetPassword = customPassword || student.nim;
  if (targetPassword.length < 4) {
    res.status(400).json({ error: 'Password minimal 4 karakter.' });
    return;
  }

  const hashed = hashPasswordSync(targetPassword);
  db.prepare(`UPDATE profiles SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashed,
    student.profile_id
  );
  logAudit(req.auth!.profileId, 'RESET_STUDENT_PASSWORD', 'student', student.id, {
    nim: student.nim,
    resetToNim: !customPassword,
  });
  res.json({
    ok: true,
    message: customPassword
      ? `Password untuk ${student.full_name} berhasil diperbarui.`
      : `Password untuk ${student.full_name} berhasil direset ke NIM (${student.nim}).`,
  });
});

// ---------------------------------------------------------------------------
// STUDENT STATUS (MANUAL & EXCEL IMPORT)
// ---------------------------------------------------------------------------
adminRouter.patch('/students/:id/status', (req: AuthedRequest, res) => {
  const newStatus = String(req.body?.status ?? '').trim() as StudentStatus;
  const reason = String(req.body?.reason ?? '').trim();
  if (!['hijau', 'netral', 'merah'].includes(newStatus)) {
    res.status(400).json({ error: 'Status harus hijau, netral, atau merah.' });
    return;
  }
  const student = db
    .prepare(`SELECT id, profile_id, status, full_name FROM students WHERE id = ?`)
    .get(req.params.id) as { id: string; profile_id: string; status: StudentStatus; full_name: string } | undefined;
  if (!student) {
    res.status(404).json({ error: 'Mahasiswa tidak ditemukan.' });
    return;
  }

  withTransaction(() => {
    db.prepare(`UPDATE students SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      newStatus,
      student.id
    );
    db.prepare(`
      INSERT INTO student_status_history (id, student_id, previous_status, new_status, reason, source, changed_by)
      VALUES (?, ?, ?, ?, ?, 'manual', ?)
    `).run(crypto.randomUUID(), student.id, student.status, newStatus, reason, req.auth!.profileId);

    const statusLabel =
      newStatus === 'hijau' ? 'HIJAU — LULUS' : newStatus === 'merah' ? 'MERAH — TIDAK AKTIF / AFK' : 'NETRAL — AKTIF';
    createNotification(
      student.profile_id,
      'Perubahan Status Akademik',
      `Status Anda diperbarui menjadi ${statusLabel}.${reason ? ` Catatan: ${reason}` : ''}`,
      'status'
    );
    logAudit(req.auth!.profileId, 'UPDATE_STUDENT_STATUS', 'student', student.id, {
      from: student.status,
      to: newStatus,
      reason,
    });
  });

  res.json({ ok: true });
});

adminRouter.get('/status-history', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT ssh.*, s.nim, s.full_name AS student_name, c.name AS class_name, p.full_name AS changed_by_name
      FROM student_status_history ssh
      JOIN students s ON s.id = ssh.student_id
      JOIN classes c ON c.id = s.class_id
      LEFT JOIN profiles p ON p.id = ssh.changed_by
      ORDER BY ssh.created_at DESC
      LIMIT 100
    `)
    .all();
  res.json({ history: rows });
});

function normalizeStatusInput(raw: string): StudentStatus | null {
  const s = raw.trim().toLowerCase();
  if (['hijau', 'lulus', 'green', 'passed'].includes(s)) return 'hijau';
  if (['netral', 'aktif', 'neutral', 'active'].includes(s)) return 'netral';
  if (['merah', 'tidak aktif', 'afk', 'nonaktif', 'red', 'inactive'].includes(s)) return 'merah';
  return null;
}

adminRouter.post('/import/status/preview', uploadMemory.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File Excel (.xlsx / .xls / .csv) wajib diunggah.' });
    return;
  }

  const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const seenNims = new Set<string>();
  const previewRows = rawRows.map((row, idx) => {
    const keys = Object.keys(row);
    const nimKey = keys.find((k) => k.trim().toLowerCase() === 'nim') ?? keys.find((k) => k.toLowerCase().includes('nim'));
    const statusKey =
      keys.find((k) => k.trim().toLowerCase() === 'status') ?? keys.find((k) => k.toLowerCase().includes('status'));
    const reasonKey = keys.find((k) => ['keterangan', 'catatan', 'reason'].includes(k.trim().toLowerCase()));

    const nim = nimKey ? String(row[nimKey]).trim() : '';
    const rawStatus = statusKey ? String(row[statusKey]).trim() : '';
    const reason = reasonKey ? String(row[reasonKey]).trim() : 'Pembaruan melalui Impor Excel';
    const parsedStatus = normalizeStatusInput(rawStatus);

    if (!nim) {
      return { rowNumber: idx + 2, nim: '', rawStatus, reason, matchState: 'invalid', error: 'Kolom NIM kosong' };
    }
    if (seenNims.has(nim)) {
      return { rowNumber: idx + 2, nim, rawStatus, reason, matchState: 'duplicate', error: 'NIM duplikat di dalam file' };
    }
    seenNims.add(nim);

    const student = db
      .prepare(`
        SELECT s.id, s.nim, s.full_name, s.status, c.name AS class_name
        FROM students s
        JOIN classes c ON c.id = s.class_id
        WHERE s.nim = ?
      `)
      .get(nim) as
      | { id: string; nim: string; full_name: string; status: StudentStatus; class_name: string }
      | undefined;

    if (!student) {
      return { rowNumber: idx + 2, nim, rawStatus, reason, matchState: 'not_found', error: 'NIM tidak ditemukan' };
    }
    if (!parsedStatus) {
      return {
        rowNumber: idx + 2,
        nim,
        student_id: student.id,
        full_name: student.full_name,
        class_name: student.class_name,
        current_status: student.status,
        rawStatus,
        reason,
        matchState: 'invalid',
        error: `Status "${rawStatus}" tidak dikenali (gunakan Hijau/Lulus, Netral/Aktif, Merah/AFK)`,
      };
    }

    return {
      rowNumber: idx + 2,
      nim,
      student_id: student.id,
      full_name: student.full_name,
      class_name: student.class_name,
      current_status: student.status,
      new_status: parsedStatus,
      reason,
      matchState: 'matched',
    };
  });

  res.json({
    fileName: req.file.originalname,
    rows: previewRows,
    summary: {
      total: previewRows.length,
      matched: previewRows.filter((r) => r.matchState === 'matched').length,
      notFound: previewRows.filter((r) => r.matchState === 'not_found').length,
      duplicates: previewRows.filter((r) => r.matchState === 'duplicate').length,
      invalid: previewRows.filter((r) => r.matchState === 'invalid').length,
    },
  });
});

adminRouter.post('/import/status/commit', (req: AuthedRequest, res) => {
  const fileName = String(req.body?.fileName ?? 'status_import.xlsx');
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const validRows = rows.filter(
    (r: any) => r.matchState === 'matched' && r.student_id && ['hijau', 'netral', 'merah'].includes(r.new_status)
  );

  if (validRows.length === 0) {
    res.status(400).json({ error: 'Tidak ada baris valid untuk disimpan.' });
    return;
  }

  let updatedCount = 0;
  withTransaction(() => {
    for (const r of validRows) {
      const student = db
        .prepare(`SELECT id, profile_id, status FROM students WHERE id = ?`)
        .get(r.student_id) as { id: string; profile_id: string; status: StudentStatus } | undefined;
      if (!student) continue;

      if (student.status !== r.new_status) {
        db.prepare(`UPDATE students SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
          r.new_status,
          student.id
        );
        db.prepare(`
          INSERT INTO student_status_history (id, student_id, previous_status, new_status, reason, source, changed_by)
          VALUES (?, ?, ?, ?, ?, 'excel', ?)
        `).run(
          crypto.randomUUID(),
          student.id,
          student.status,
          r.new_status,
          String(r.reason ?? 'Pembaruan melalui Impor Excel'),
          req.auth!.profileId
        );
        createNotification(
          student.profile_id,
          'Status Akademik Diperbarui',
          `Status mahasiswa Anda diubah menjadi ${String(r.new_status).toUpperCase()} melalui pembaruan data kelas.`,
          'status'
        );
        updatedCount++;
      }
    }

    const importId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO excel_import_history (id, import_type, file_name, total_rows, matched_rows, skipped_rows, error_rows, summary_json, imported_by)
      VALUES (?, 'student_status', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      importId,
      fileName,
      rows.length,
      validRows.length,
      rows.length - validRows.length,
      rows.filter((r: any) => r.matchState !== 'matched').length,
      JSON.stringify({ updatedCount }),
      req.auth!.profileId
    );

    createNotification(
      req.auth!.profileId,
      'Impor Status Mahasiswa Selesai',
      `${updatedCount} status mahasiswa berhasil diperbarui dari ${fileName}.`,
      'import'
    );
    logAudit(req.auth!.profileId, 'EXCEL_IMPORT_STATUS', 'excel_import_history', importId, {
      fileName,
      updatedCount,
    });
  });

  res.json({ ok: true, updatedCount });
});

// ---------------------------------------------------------------------------
// ATTENDANCE (MANUAL & EXCEL IMPORT)
// ---------------------------------------------------------------------------
function getAttendancePoints(status: AttendanceStatus): number {
  const settings = getSystemSettings();
  return Number(settings.points[status] ?? 0);
}

adminRouter.get('/attendance', (req, res) => {
  const classId = String(req.query.classId ?? '').trim();
  const attendanceDate = String(req.query.date ?? getJakartaDateString()).trim();
  const meetingNumber = Math.max(1, Number(req.query.meetingNumber ?? 1));
  const includeAfk = req.query.includeAfk === '1' || req.query.includeAfk === 'true';

  if (!classId) {
    res.status(400).json({ error: 'classId wajib dipilih.' });
    return;
  }

  const statusRows = db
    .prepare(`SELECT status, COUNT(*) AS c FROM students WHERE class_id = ? GROUP BY status`)
    .all(classId) as Array<{ status: StudentStatus; c: number }>;
  const counts = { hijau: 0, netral: 0, merah: 0 };
  for (const row of statusRows) {
    counts[row.status] = Number(row.c);
  }

  const statusFilterSql = includeAfk
    ? ''
    : `AND (s.status IN ('hijau', 'netral') OR a.id IS NOT NULL)`;

  const students = db
    .prepare(`
      SELECT s.id AS student_id, s.nim, s.full_name, s.status AS student_status,
             a.id AS attendance_id, a.status AS attendance_status, a.source
      FROM students s
      LEFT JOIN attendance a
        ON a.student_id = s.id AND a.attendance_date = ? AND a.meeting_number = ?
      WHERE s.class_id = ? ${statusFilterSql}
      ORDER BY s.nim ASC
    `)
    .all(attendanceDate, meetingNumber, classId);

  res.json({ students, attendanceDate, meetingNumber, counts, includeAfk });
});

adminRouter.post('/attendance/manual', (req: AuthedRequest, res) => {
  const classId = String(req.body?.classId ?? '').trim();
  const attendanceDate = String(req.body?.attendanceDate ?? '').trim();
  const meetingNumber = Math.max(1, Number(req.body?.meetingNumber ?? 1));
  const records = Array.isArray(req.body?.records) ? req.body.records : [];

  if (!classId || !attendanceDate || records.length === 0) {
    res.status(400).json({ error: 'Kelas, tanggal, pertemuan, dan daftar absensi wajib diisi.' });
    return;
  }

  const refId = `${attendanceDate}:m${meetingNumber}`;
  let savedCount = 0;

  withTransaction(() => {
    for (const rec of records) {
      const studentId = String(rec.student_id ?? '').trim();
      const status = String(rec.status ?? '').trim() as AttendanceStatus;
      if (!studentId || !['hadir', 'izin', 'sakit', 'alpha'].includes(status)) continue;

      const belongs = db
        .prepare(`SELECT id FROM students WHERE id = ? AND class_id = ?`)
        .get(studentId, classId) as { id: string } | undefined;
      if (!belongs) continue;

      const existing = db
        .prepare(`SELECT id, status FROM attendance WHERE student_id = ? AND attendance_date = ? AND meeting_number = ?`)
        .get(studentId, attendanceDate, meetingNumber) as { id: string; status: AttendanceStatus } | undefined;

      const targetPoints = getAttendancePoints(status);

      if (!existing) {
        const attId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO attendance (id, student_id, class_id, attendance_date, meeting_number, status, source, recorded_by)
          VALUES (?, ?, ?, ?, ?, ?, 'manual', ?)
        `).run(attId, studentId, classId, attendanceDate, meetingNumber, status, req.auth!.profileId);

        if (targetPoints !== 0) {
          db.prepare(`
            INSERT OR IGNORE INTO point_transactions (id, student_id, amount, source, description, reference_type, reference_id, admin_id)
            VALUES (?, ?, ?, 'attendance', ?, 'attendance', ?, ?)
          `).run(
            crypto.randomUUID(),
            studentId,
            targetPoints,
            `Kehadiran Pertemuan ${meetingNumber} (${attendanceDate}) — ${status.toUpperCase()}`,
            refId,
            req.auth!.profileId
          );
          recalculateStudentTotals(studentId);
        }
        savedCount++;
      } else if (existing.status !== status) {
        const oldPoints = getAttendancePoints(existing.status);
        const delta = targetPoints - oldPoints;

        db.prepare(`
          UPDATE attendance SET status = ?, updated_at = datetime('now') WHERE id = ?
        `).run(status, existing.id);

        if (delta !== 0) {
          // Use adjustment transaction so point ledger history is never deleted
          db.prepare(`
            INSERT INTO point_transactions (id, student_id, amount, source, description, reference_type, reference_id, admin_id)
            VALUES (?, ?, ?, 'adjustment', ?, 'attendance_adjust', ?, ?)
          `).run(
            crypto.randomUUID(),
            studentId,
            delta,
            `Penyesuaian absensi Pertemuan ${meetingNumber} (${attendanceDate}): ${existing.status.toUpperCase()} → ${status.toUpperCase()}`,
            `${refId}:${Date.now()}`,
            req.auth!.profileId
          );
          recalculateStudentTotals(studentId);
        }
        savedCount++;
      }
    }

    logAudit(req.auth!.profileId, 'MANUAL_ATTENDANCE_SAVE', 'attendance', refId, {
      classId,
      attendanceDate,
      meetingNumber,
      savedCount,
    });
  });

  res.json({ ok: true, savedCount });
});

adminRouter.patch('/students/:studentId/attendance/:attendanceId', (req: AuthedRequest, res) => {
  const studentId = String(req.params.studentId ?? '').trim();
  const attendanceId = String(req.params.attendanceId ?? '').trim();
  const newStatus = String(req.body?.status ?? '').trim().toLowerCase() as AttendanceStatus;
  const note = String(req.body?.note ?? '').trim().slice(0, 200);

  if (!['hadir', 'izin', 'sakit', 'alpha'].includes(newStatus)) {
    res.status(400).json({ error: 'Status absensi harus hadir, izin, sakit, atau alpha.' });
    return;
  }

  const existing = db
    .prepare(`
      SELECT id, student_id, class_id, attendance_date, meeting_number, status, source
      FROM attendance
      WHERE id = ? AND student_id = ?
    `)
    .get(attendanceId, studentId) as
    | {
        id: string;
        student_id: string;
        class_id: string;
        attendance_date: string;
        meeting_number: number;
        status: AttendanceStatus;
        source: string;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Data absensi mahasiswa tidak ditemukan.' });
    return;
  }

  if (existing.status === newStatus) {
    const curStudent = db
      .prepare(`SELECT total_points FROM students WHERE id = ?`)
      .get(studentId) as { total_points: number } | undefined;
    res.json({
      ok: true,
      attendance: existing,
      previousStatus: existing.status,
      newStatus,
      pointDelta: 0,
      totalPoints: Number(curStudent?.total_points ?? 0),
    });
    return;
  }

  const oldPoints = getAttendancePoints(existing.status);
  const targetPoints = getAttendancePoints(newStatus);
  const delta = targetPoints - oldPoints;
  const refId = `${existing.attendance_date}:m${existing.meeting_number}:${Date.now()}`;

  let totalPoints = 0;

  withTransaction(() => {
    db.prepare(`
      UPDATE attendance
      SET status = ?, updated_at = datetime('now')
      WHERE id = ? AND student_id = ?
    `).run(newStatus, attendanceId, studentId);

    if (delta !== 0) {
      const noteSuffix = note ? ` — ${note}` : '';
      db.prepare(`
        INSERT INTO point_transactions (id, student_id, amount, source, description, reference_type, reference_id, admin_id)
        VALUES (?, ?, ?, 'adjustment', ?, 'attendance_adjust', ?, ?)
      `).run(
        crypto.randomUUID(),
        studentId,
        delta,
        `Koreksi absensi Pertemuan ${existing.meeting_number} (${existing.attendance_date}): ${existing.status.toUpperCase()} → ${newStatus.toUpperCase()}${noteSuffix}`,
        refId,
        req.auth!.profileId
      );
      recalculateStudentTotals(studentId);
    }

    const updatedStudent = db
      .prepare(`SELECT total_points FROM students WHERE id = ?`)
      .get(studentId) as { total_points: number } | undefined;
    totalPoints = Number(updatedStudent?.total_points ?? 0);

    logAudit(req.auth!.profileId, 'EDIT_STUDENT_ATTENDANCE', 'attendance', attendanceId, {
      studentId,
      attendanceDate: existing.attendance_date,
      meetingNumber: existing.meeting_number,
      previousStatus: existing.status,
      newStatus,
      pointDelta: delta,
      note: note || undefined,
    });
  });

  res.json({
    ok: true,
    attendance: { ...existing, status: newStatus },
    previousStatus: existing.status,
    newStatus,
    pointDelta: delta,
    totalPoints,
  });
});

adminRouter.get('/attendance/reset-preview', (req: AuthedRequest, res) => {
  const classId = String(req.query.classId ?? '').trim();

  let scopeLabel = 'Semua Mahasiswa (Seluruh Kelas)';
  if (classId) {
    const cls = db.prepare(`SELECT id, name FROM classes WHERE id = ?`).get(classId) as
      | { id: string; name: string }
      | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    scopeLabel = `Kelas ${cls.name}`;
  }

  const attStats = classId
    ? (db
        .prepare(`
          SELECT COUNT(*) AS cnt, COUNT(DISTINCT student_id) AS studentsCnt
          FROM attendance
          WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)
        `)
        .get(classId) as { cnt: number; studentsCnt: number })
    : (db
        .prepare(`
          SELECT COUNT(*) AS cnt, COUNT(DISTINCT student_id) AS studentsCnt
          FROM attendance
        `)
        .get() as { cnt: number; studentsCnt: number });

  const ptStats = classId
    ? (db
        .prepare(`
          SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS pointsSum
          FROM point_transactions
          WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)
            AND (source = 'attendance' OR reference_type IN ('attendance', 'attendance_adjust'))
        `)
        .get(classId) as { cnt: number; pointsSum: number })
    : (db
        .prepare(`
          SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS pointsSum
          FROM point_transactions
          WHERE source = 'attendance' OR reference_type IN ('attendance', 'attendance_adjust')
        `)
        .get() as { cnt: number; pointsSum: number });

  res.json({
    classId: classId || null,
    scopeLabel,
    totalAttendanceRecords: Number(attStats?.cnt ?? 0),
    totalStudentsWithAttendance: Number(attStats?.studentsCnt ?? 0),
    totalPointTransactions: Number(ptStats?.cnt ?? 0),
    totalPointsToReset: Number(ptStats?.pointsSum ?? 0),
  });
});

adminRouter.post('/attendance/reset', (req: AuthedRequest, res) => {
  const confirmText = String(req.body?.confirmText ?? '')
    .trim()
    .toUpperCase();
  if (confirmText !== 'HAPUS') {
    res.status(400).json({
      error: 'Ketik HAPUS pada kolom konfirmasi untuk menghapus data absensi.',
    });
    return;
  }

  const classId = String(req.body?.classId ?? '').trim();
  let scopeLabel = 'Semua Mahasiswa (Seluruh Kelas)';

  if (classId) {
    const cls = db.prepare(`SELECT id, name FROM classes WHERE id = ?`).get(classId) as
      | { id: string; name: string }
      | undefined;
    if (!cls) {
      res.status(400).json({ error: 'Kelas target tidak ditemukan.' });
      return;
    }
    scopeLabel = `Kelas ${cls.name}`;
  }

  let deletedAttendanceCount = 0;
  let deletedPointTransactionsCount = 0;
  let affectedStudentsCount = 0;

  withTransaction(() => {
    const affectedStudentRows = classId
      ? (db
          .prepare(`SELECT id FROM students WHERE class_id = ?`)
          .all(classId) as Array<{ id: string }>)
      : (db
          .prepare(`
            SELECT DISTINCT student_id AS id FROM attendance
            UNION
            SELECT DISTINCT student_id AS id FROM point_transactions
            WHERE source = 'attendance' OR reference_type IN ('attendance', 'attendance_adjust')
          `)
          .all() as Array<{ id: string }>);

    const ptDeleteRes = classId
      ? db
          .prepare(`
            DELETE FROM point_transactions
            WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)
              AND (source = 'attendance' OR reference_type IN ('attendance', 'attendance_adjust'))
          `)
          .run(classId)
      : db
          .prepare(`
            DELETE FROM point_transactions
            WHERE source = 'attendance' OR reference_type IN ('attendance', 'attendance_adjust')
          `)
          .run();

    const attDeleteRes = classId
      ? db
          .prepare(`
            DELETE FROM attendance
            WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)
          `)
          .run(classId)
      : db.prepare(`DELETE FROM attendance`).run();

    deletedPointTransactionsCount = Number(ptDeleteRes.changes ?? 0);
    deletedAttendanceCount = Number(attDeleteRes.changes ?? 0);

    const validStudentIds = new Set<string>();
    for (const row of affectedStudentRows) {
      if (row?.id) validStudentIds.add(row.id);
    }

    for (const studentId of validStudentIds) {
      const exists = db.prepare(`SELECT id FROM students WHERE id = ?`).get(studentId);
      if (exists) {
        recalculateStudentTotals(studentId);
        affectedStudentsCount++;
      }
    }

    createNotification(
      req.auth!.profileId,
      'Data Absensi Dihapus',
      `${deletedAttendanceCount} catatan absensi dan ${deletedPointTransactionsCount} transaksi poin absensi (${scopeLabel}) telah dihapus untuk persiapan impor ulang.`,
      'attendance'
    );

    logAudit(req.auth!.profileId, 'RESET_ATTENDANCE', 'attendance', classId || 'all', {
      scopeLabel,
      deletedAttendanceCount,
      deletedPointTransactionsCount,
      affectedStudentsCount,
    });
  });

  res.json({
    ok: true,
    scopeLabel,
    deletedAttendanceCount,
    deletedPointTransactionsCount,
    affectedStudentsCount,
  });
});

function computeOfflineRuntimeStatus(
  session: { is_active: number | boolean; start_at: string; end_at: string },
  nowJakarta: string
): 'open' | 'upcoming' | 'ended' | 'closed' {
  if (!session.is_active) return 'closed';
  if (nowJakarta < session.start_at) return 'upcoming';
  if (nowJakarta > session.end_at) return 'ended';
  return 'open';
}

adminRouter.get('/attendance/offline', (_req, res) => {
  const nowJakarta = getJakartaDateTimeString();
  const sessions = db
    .prepare(`
      SELECT * FROM offline_attendance_sessions
      ORDER BY attendance_date DESC, start_at DESC, created_at DESC
    `)
    .all() as Array<Record<string, any>>;

  const targetsStmt = db.prepare(`
    SELECT t.class_id, c.name AS class_name, t.study_program_id, sp.name AS study_program_name
    FROM offline_attendance_targets t
    JOIN classes c ON c.id = t.class_id
    JOIN study_programs sp ON sp.id = t.study_program_id
    WHERE t.session_id = ?
    ORDER BY sp.name ASC, c.name ASC
  `);

  const totalActiveStudentsCount = Number(
    (
      db
        .prepare(`SELECT COUNT(*) AS c FROM students WHERE status IN ('netral', 'hijau')`)
        .get() as { c: number }
    ).c
  );

  const enriched = sessions.map((s) => {
    const targetAll = Boolean(s.target_all_classes);
    const targets = targetAll
      ? []
      : (targetsStmt.all(s.id) as Array<{
          class_id: string;
          class_name: string;
          study_program_id: string;
          study_program_name: string;
        }>);

    let checkedInCount = 0;
    let luringCount = 0;
    let targetStudentCount = totalActiveStudentsCount;

    if (targetAll) {
      const stats = db
        .prepare(`
          SELECT
            COUNT(CASE WHEN status = 'hadir' THEN 1 END) AS hadir_count,
            COUNT(CASE WHEN status = 'hadir' AND source = 'luring' THEN 1 END) AS luring_count
          FROM attendance
          WHERE attendance_date = ? AND meeting_number = ?
        `)
        .get(s.attendance_date, s.meeting_number) as {
        hadir_count: number;
        luring_count: number;
      };
      checkedInCount = Number(stats?.hadir_count ?? 0);
      luringCount = Number(stats?.luring_count ?? 0);
    } else if (targets.length > 0) {
      const classIds = targets.map((t) => t.class_id);
      const placeholders = classIds.map(() => '?').join(',');
      const stats = db
        .prepare(`
          SELECT
            COUNT(CASE WHEN status = 'hadir' THEN 1 END) AS hadir_count,
            COUNT(CASE WHEN status = 'hadir' AND source = 'luring' THEN 1 END) AS luring_count
          FROM attendance
          WHERE attendance_date = ? AND meeting_number = ? AND class_id IN (${placeholders})
        `)
        .get(s.attendance_date, s.meeting_number, ...classIds) as {
        hadir_count: number;
        luring_count: number;
      };
      checkedInCount = Number(stats?.hadir_count ?? 0);
      luringCount = Number(stats?.luring_count ?? 0);

      const stuCountRow = db
        .prepare(
          `SELECT COUNT(*) AS c FROM students WHERE class_id IN (${placeholders}) AND status IN ('netral', 'hijau')`
        )
        .get(...classIds) as { c: number };
      targetStudentCount = Number(stuCountRow?.c ?? 0);
    } else {
      targetStudentCount = 0;
    }

    return {
      ...s,
      target_all_classes: targetAll,
      is_active: Boolean(s.is_active),
      runtime_status: computeOfflineRuntimeStatus(
        { is_active: s.is_active, start_at: s.start_at, end_at: s.end_at },
        nowJakarta
      ),
      targets,
      checked_in_count: checkedInCount,
      luring_count: luringCount,
      target_student_count: targetStudentCount,
    };
  });

  res.json({ sessions: enriched, nowJakarta });
});

adminRouter.post('/attendance/offline', (req: AuthedRequest, res) => {
  const title = String(req.body?.title ?? '').trim();
  const location = String(req.body?.location ?? '').trim();
  const notes = String(req.body?.notes ?? '').trim();
  const attendanceDate = String(req.body?.attendance_date ?? '').trim();
  const meetingNumber = Math.max(1, Math.round(Number(req.body?.meeting_number ?? 1)));
  const startTime = String(req.body?.start_time ?? '').trim();
  const endTime = String(req.body?.end_time ?? '').trim();
  const targetAllClasses = req.body?.target_all_classes !== false;
  const classIds: string[] = Array.isArray(req.body?.class_ids)
    ? Array.from(new Set(req.body.class_ids.map(String).filter(Boolean)))
    : [];

  if (!title) {
    res.status(400).json({ error: 'Judul sesi absensi luring wajib diisi.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) {
    res.status(400).json({ error: 'Format tanggal tidak valid (gunakan YYYY-MM-DD).' });
    return;
  }
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    res.status(400).json({ error: 'Format jam mulai dan selesai tidak valid (HH:MM).' });
    return;
  }
  if (endTime <= startTime) {
    res.status(400).json({ error: 'Jam selesai harus lebih besar dari jam mulai.' });
    return;
  }

  let targetClasses: Array<{ id: string; study_program_id: string }> = [];
  if (!targetAllClasses) {
    if (classIds.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu kelas target atau aktifkan Semua Kelas.' });
      return;
    }
    const placeholders = classIds.map(() => '?').join(',');
    targetClasses = db
      .prepare(`SELECT id, study_program_id FROM classes WHERE id IN (${placeholders})`)
      .all(...classIds) as Array<{ id: string; study_program_id: string }>;
    if (targetClasses.length === 0) {
      res.status(400).json({ error: 'Kelas target tidak ditemukan.' });
      return;
    }
  }

  const startAt = `${attendanceDate}T${startTime}`;
  const endAt = `${attendanceDate}T${endTime}`;
  const sessionId = crypto.randomUUID();

  withTransaction(() => {
    db.prepare(`
      INSERT INTO offline_attendance_sessions (
        id, title, location, notes, attendance_date, meeting_number,
        start_at, end_at, target_all_classes, is_active, created_by
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      sessionId,
      title,
      location,
      notes,
      attendanceDate,
      meetingNumber,
      startAt,
      endAt,
      targetAllClasses ? 1 : 0,
      req.auth!.profileId
    );

    if (!targetAllClasses) {
      const insertTarget = db.prepare(`
        INSERT INTO offline_attendance_targets (id, session_id, study_program_id, class_id)
        VALUES (?, ?, ?, ?)
      `);
      for (const tc of targetClasses) {
        insertTarget.run(crypto.randomUUID(), sessionId, tc.study_program_id, tc.id);
      }
    }

    // Notify target active/lulus students
    let targetProfiles: Array<{ profile_id: string }> = [];
    if (targetAllClasses) {
      targetProfiles = db
        .prepare(`SELECT profile_id FROM students WHERE status IN ('netral', 'hijau')`)
        .all() as Array<{ profile_id: string }>;
    } else {
      const ids = targetClasses.map((c) => c.id);
      const placeholders = ids.map(() => '?').join(',');
      targetProfiles = db
        .prepare(
          `SELECT profile_id FROM students WHERE class_id IN (${placeholders}) AND status IN ('netral', 'hijau')`
        )
        .all(...ids) as Array<{ profile_id: string }>;
    }

    for (const p of targetProfiles) {
      createNotification(
        p.profile_id,
        'Absensi Luring Dijadwalkan',
        `${title} (Pertemuan ${meetingNumber}, ${attendanceDate} pukul ${startTime}–${endTime} WIB). Buka menu Absensi dan tekan Hadir.`,
        'attendance'
      );
    }

    logAudit(req.auth!.profileId, 'CREATE_OFFLINE_ATTENDANCE', 'offline_attendance_sessions', sessionId, {
      title,
      attendanceDate,
      meetingNumber,
      startAt,
      endAt,
      targetAllClasses,
      classCount: targetAllClasses ? 'ALL' : targetClasses.length,
    });
  });

  res.status(201).json({ ok: true, id: sessionId });
});

adminRouter.patch('/attendance/offline/:id', (req: AuthedRequest, res) => {
  const sessionId = String(req.params.id ?? '').trim();
  const existing = db
    .prepare(`SELECT * FROM offline_attendance_sessions WHERE id = ?`)
    .get(sessionId) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Sesi absensi luring tidak ditemukan.' });
    return;
  }

  // Allow quick toggle of is_active without requiring full form fields
  if (
    typeof req.body?.is_active === 'boolean' &&
    req.body?.title === undefined &&
    req.body?.attendance_date === undefined
  ) {
    const nextActive = req.body.is_active ? 1 : 0;
    db.prepare(
      `UPDATE offline_attendance_sessions SET is_active = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(nextActive, sessionId);
    logAudit(
      req.auth!.profileId,
      nextActive ? 'REOPEN_OFFLINE_ATTENDANCE' : 'CLOSE_OFFLINE_ATTENDANCE',
      'offline_attendance_sessions',
      sessionId,
      { is_active: Boolean(nextActive) }
    );
    res.json({ ok: true, is_active: Boolean(nextActive) });
    return;
  }

  const title = String(req.body?.title ?? existing.title).trim();
  const location = String(req.body?.location ?? existing.location).trim();
  const notes = String(req.body?.notes ?? existing.notes).trim();
  const attendanceDate = String(req.body?.attendance_date ?? existing.attendance_date).trim();
  const meetingNumber = Math.max(
    1,
    Math.round(Number(req.body?.meeting_number ?? existing.meeting_number))
  );
  const startTime = String(req.body?.start_time ?? String(existing.start_at).slice(11, 16)).trim();
  const endTime = String(req.body?.end_time ?? String(existing.end_at).slice(11, 16)).trim();
  const targetAllClasses =
    req.body?.target_all_classes === undefined
      ? Boolean(existing.target_all_classes)
      : Boolean(req.body.target_all_classes);
  const classIds: string[] = Array.isArray(req.body?.class_ids)
    ? Array.from(new Set(req.body.class_ids.map(String).filter(Boolean)))
    : [];

  if (!title) {
    res.status(400).json({ error: 'Judul sesi absensi luring wajib diisi.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) {
    res.status(400).json({ error: 'Format tanggal tidak valid.' });
    return;
  }
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime) || endTime <= startTime) {
    res.status(400).json({ error: 'Jam selesai harus lebih besar dari jam mulai.' });
    return;
  }

  let targetClasses: Array<{ id: string; study_program_id: string }> = [];
  if (!targetAllClasses) {
    if (classIds.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu kelas target.' });
      return;
    }
    const placeholders = classIds.map(() => '?').join(',');
    targetClasses = db
      .prepare(`SELECT id, study_program_id FROM classes WHERE id IN (${placeholders})`)
      .all(...classIds) as Array<{ id: string; study_program_id: string }>;
    if (targetClasses.length === 0) {
      res.status(400).json({ error: 'Kelas target tidak ditemukan.' });
      return;
    }
  }

  const startAt = `${attendanceDate}T${startTime}`;
  const endAt = `${attendanceDate}T${endTime}`;

  withTransaction(() => {
    db.prepare(`
      UPDATE offline_attendance_sessions
      SET title = ?, location = ?, notes = ?, attendance_date = ?, meeting_number = ?,
          start_at = ?, end_at = ?, target_all_classes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      title,
      location,
      notes,
      attendanceDate,
      meetingNumber,
      startAt,
      endAt,
      targetAllClasses ? 1 : 0,
      sessionId
    );

    db.prepare(`DELETE FROM offline_attendance_targets WHERE session_id = ?`).run(sessionId);
    if (!targetAllClasses) {
      const insertTarget = db.prepare(`
        INSERT INTO offline_attendance_targets (id, session_id, study_program_id, class_id)
        VALUES (?, ?, ?, ?)
      `);
      for (const tc of targetClasses) {
        insertTarget.run(crypto.randomUUID(), sessionId, tc.study_program_id, tc.id);
      }
    }

    logAudit(req.auth!.profileId, 'UPDATE_OFFLINE_ATTENDANCE', 'offline_attendance_sessions', sessionId, {
      title,
      attendanceDate,
      meetingNumber,
      startAt,
      endAt,
      targetAllClasses,
    });
  });

  res.json({ ok: true });
});

adminRouter.delete('/attendance/offline/:id', (req: AuthedRequest, res) => {
  const sessionId = String(req.params.id ?? '').trim();
  const existing = db
    .prepare(`SELECT id, title FROM offline_attendance_sessions WHERE id = ?`)
    .get(sessionId) as { id: string; title: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Sesi absensi luring tidak ditemukan.' });
    return;
  }

  withTransaction(() => {
    db.prepare(`UPDATE attendance SET session_id = NULL WHERE session_id = ?`).run(sessionId);
    db.prepare(`DELETE FROM offline_attendance_sessions WHERE id = ?`).run(sessionId);
    logAudit(req.auth!.profileId, 'DELETE_OFFLINE_ATTENDANCE', 'offline_attendance_sessions', sessionId, {
      title: existing.title,
    });
  });

  res.json({ ok: true });
});

adminRouter.get('/attendance/offline/:id/attendees', (req, res) => {
  const sessionId = String(req.params.id ?? '').trim();
  const session = db
    .prepare(`SELECT * FROM offline_attendance_sessions WHERE id = ?`)
    .get(sessionId) as Record<string, any> | undefined;
  if (!session) {
    res.status(404).json({ error: 'Sesi absensi luring tidak ditemukan.' });
    return;
  }

  let rows: Array<Record<string, any>> = [];
  if (session.target_all_classes) {
    rows = db
      .prepare(`
        SELECT a.id, a.student_id, a.status, a.source, a.created_at, a.updated_at,
               s.nim, s.full_name, c.name AS class_name, sp.name AS study_program_name
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        JOIN classes c ON c.id = a.class_id
        JOIN study_programs sp ON sp.id = s.study_program_id
        WHERE a.attendance_date = ? AND a.meeting_number = ?
        ORDER BY a.updated_at DESC, s.nim ASC
      `)
      .all(session.attendance_date, session.meeting_number) as Array<Record<string, any>>;
  } else {
    const targets = db
      .prepare(`SELECT class_id FROM offline_attendance_targets WHERE session_id = ?`)
      .all(sessionId) as Array<{ class_id: string }>;
    if (targets.length > 0) {
      const classIds = targets.map((t) => t.class_id);
      const placeholders = classIds.map(() => '?').join(',');
      rows = db
        .prepare(`
          SELECT a.id, a.student_id, a.status, a.source, a.created_at, a.updated_at,
                 s.nim, s.full_name, c.name AS class_name, sp.name AS study_program_name
          FROM attendance a
          JOIN students s ON s.id = a.student_id
          JOIN classes c ON c.id = a.class_id
          JOIN study_programs sp ON sp.id = s.study_program_id
          WHERE a.attendance_date = ? AND a.meeting_number = ? AND a.class_id IN (${placeholders})
          ORDER BY a.updated_at DESC, s.nim ASC
        `)
        .all(session.attendance_date, session.meeting_number, ...classIds) as Array<
        Record<string, any>
      >;
    }
  }

  res.json({ session, attendees: rows });
});

function normalizeAttendanceInput(raw: string): AttendanceStatus | null {
  const v = raw.trim().toLowerCase();
  if (
    ['hadir', 'h', 'd', 'disp', 'dispen', 'dispensasi', 'dispensation', 'dispen hadir', 'present', 'masuk'].includes(v) ||
    v.startsWith('dispen')
  ) {
    return 'hadir';
  }
  if (['izin', 'i', 'permit', 'excused'].includes(v)) return 'izin';
  if (['sakit', 's', 'sick'].includes(v)) return 'sakit';
  if (['alpha', 'a', 'alpa', 'absent', 'tanpa keterangan'].includes(v)) return 'alpha';
  return null;
}

adminRouter.post('/import/attendance/preview', uploadMemory.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File Excel absensi wajib diunggah.' });
    return;
  }

  const attendanceDate = String(req.body?.attendanceDate ?? getJakartaDateString()).trim();
  const meetingNumber = Math.max(1, Number(req.body?.meetingNumber ?? 1));

  const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const seenNims = new Set<string>();
  const previewRows = rawRows.map((row, idx) => {
    const keys = Object.keys(row);
    const nimKey = keys.find((k) => k.trim().toLowerCase() === 'nim') ?? keys.find((k) => k.toLowerCase().includes('nim'));
    const statusKey =
      keys.find((k) => ['status', 'kehadiran', 'absensi'].includes(k.trim().toLowerCase())) ??
      keys.find((k) => k.toLowerCase().includes('status') || k.toLowerCase().includes('hadir'));

    const nim = nimKey ? String(row[nimKey]).trim() : '';
    const rawStatus = statusKey ? String(row[statusKey]).trim() : '';
    const parsedStatus = normalizeAttendanceInput(rawStatus);

    if (!nim) {
      return { rowNumber: idx + 2, nim: '', rawStatus, matchState: 'invalid', error: 'Kolom NIM kosong' };
    }
    if (seenNims.has(nim)) {
      return { rowNumber: idx + 2, nim, rawStatus, matchState: 'duplicate', error: 'NIM duplikat dalam file Excel' };
    }
    seenNims.add(nim);

    const student = db
      .prepare(`
        SELECT s.id, s.nim, s.full_name, s.status AS student_status, s.class_id, c.name AS class_name
        FROM students s
        JOIN classes c ON c.id = s.class_id
        WHERE s.nim = ?
      `)
      .get(nim) as
      | { id: string; nim: string; full_name: string; student_status: StudentStatus; class_id: string; class_name: string }
      | undefined;

    if (!student) {
      return { rowNumber: idx + 2, nim, rawStatus, matchState: 'not_found', error: 'NIM tidak terdaftar di database' };
    }
    if (!parsedStatus) {
      return {
        rowNumber: idx + 2,
        nim,
        student_id: student.id,
        full_name: student.full_name,
        student_status: student.student_status,
        class_name: student.class_name,
        rawStatus,
        matchState: 'invalid',
        error: `Status "${rawStatus}" tidak dikenali (Hadir/Izin/Sakit/Alpha)`,
      };
    }

    const existing = db
      .prepare(`SELECT id, status FROM attendance WHERE student_id = ? AND attendance_date = ? AND meeting_number = ?`)
      .get(student.id, attendanceDate, meetingNumber) as { id: string; status: string } | undefined;

    if (existing) {
      return {
        rowNumber: idx + 2,
        nim,
        student_id: student.id,
        full_name: student.full_name,
        student_status: student.student_status,
        class_id: student.class_id,
        class_name: student.class_name,
        status: parsedStatus,
        rawStatus,
        matchState: 'duplicate',
        error: `Sudah tercatat absensi (${existing.status.toUpperCase()}) pada tanggal & pertemuan ini`,
      };
    }

    return {
      rowNumber: idx + 2,
      nim,
      student_id: student.id,
      full_name: student.full_name,
      student_status: student.student_status,
      class_id: student.class_id,
      class_name: student.class_name,
      status: parsedStatus,
      pointsPreview: getAttendancePoints(parsedStatus),
      matchState: 'matched',
    };
  });

  res.json({
    fileName: req.file.originalname,
    attendanceDate,
    meetingNumber,
    rows: previewRows,
    summary: {
      total: previewRows.length,
      matched: previewRows.filter((r) => r.matchState === 'matched').length,
      notFound: previewRows.filter((r) => r.matchState === 'not_found').length,
      duplicates: previewRows.filter((r) => r.matchState === 'duplicate').length,
      invalid: previewRows.filter((r) => r.matchState === 'invalid').length,
    },
  });
});

adminRouter.post('/import/attendance/commit', (req: AuthedRequest, res) => {
  const fileName = String(req.body?.fileName ?? 'absensi.xlsx');
  const attendanceDate = String(req.body?.attendanceDate ?? '').trim();
  const meetingNumber = Math.max(1, Number(req.body?.meetingNumber ?? 1));
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];

  if (!attendanceDate) {
    res.status(400).json({ error: 'Tanggal absensi wajib diisi.' });
    return;
  }

  const validRows = rows.filter(
    (r: any) =>
      r.matchState === 'matched' && r.student_id && r.class_id && ['hadir', 'izin', 'sakit', 'alpha'].includes(r.status)
  );

  if (validRows.length === 0) {
    res.status(400).json({ error: 'Tidak ada data valid baru untuk diimpor.' });
    return;
  }

  const importId = crypto.randomUUID();
  const refId = `${attendanceDate}:m${meetingNumber}`;
  let committed = 0;

  withTransaction(() => {
    for (const r of validRows) {
      const insertAtt = db
        .prepare(`
          INSERT OR IGNORE INTO attendance (id, student_id, class_id, attendance_date, meeting_number, status, source, import_id, recorded_by)
          VALUES (?, ?, ?, ?, ?, ?, 'excel', ?, ?)
        `)
        .run(
          crypto.randomUUID(),
          r.student_id,
          r.class_id,
          attendanceDate,
          meetingNumber,
          r.status,
          importId,
          req.auth!.profileId
        );

      if (insertAtt.changes > 0) {
        const pts = getAttendancePoints(r.status);
        if (pts !== 0) {
          db.prepare(`
            INSERT OR IGNORE INTO point_transactions (id, student_id, amount, source, description, reference_type, reference_id, admin_id)
            VALUES (?, ?, ?, 'attendance', ?, 'attendance', ?, ?)
          `).run(
            crypto.randomUUID(),
            r.student_id,
            pts,
            `Kehadiran Impor Excel Pertemuan ${meetingNumber} (${attendanceDate}) — ${String(r.status).toUpperCase()}`,
            refId,
            req.auth!.profileId
          );
          recalculateStudentTotals(r.student_id);
        }
        committed++;
      }
    }

    db.prepare(`
      INSERT INTO excel_import_history (id, import_type, file_name, total_rows, matched_rows, skipped_rows, error_rows, summary_json, imported_by)
      VALUES (?, 'attendance', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      importId,
      fileName,
      rows.length,
      committed,
      rows.length - committed,
      rows.filter((r: any) => r.matchState === 'invalid' || r.matchState === 'not_found').length,
      JSON.stringify({ attendanceDate, meetingNumber, committed }),
      req.auth!.profileId
    );

    createNotification(
      req.auth!.profileId,
      'Impor Absensi Excel Berhasil',
      `${committed} data absensi (Pertemuan ${meetingNumber}, ${attendanceDate}) berhasil disimpan dari ${fileName}.`,
      'import'
    );
    logAudit(req.auth!.profileId, 'EXCEL_IMPORT_ATTENDANCE', 'excel_import_history', importId, {
      fileName,
      attendanceDate,
      meetingNumber,
      committed,
    });
  });

  res.json({ ok: true, committed, importId });
});

adminRouter.post(
  '/import/attendance/flexible-preview',
  uploadMemory.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'File Excel absensi wajib diunggah.' });
        return;
      }

      const originalName = String(req.file.originalname || 'absensi.xlsx');
      const lowerName = originalName.toLowerCase();
      if (
        !lowerName.endsWith('.xlsx') &&
        !lowerName.endsWith('.xls') &&
        !lowerName.endsWith('.csv')
      ) {
        res.status(400).json({
          error: 'Format file tidak didukung. Unggah file .xlsx, .xls, atau .csv.',
        });
        return;
      }

      const rawDate = String(req.body?.attendanceDate ?? '').trim();
      const attendanceDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : getJakartaDateString();
      const rawMeeting = Math.floor(Number(req.body?.meetingNumber ?? 1));
      const meetingNumber = Number.isFinite(rawMeeting) && rawMeeting >= 1 ? rawMeeting : 1;
      const dateMode =
        String(req.body?.dateMode ?? 'weekly_offset') === 'single_date'
          ? 'single_date'
          : 'weekly_offset';
      const overwriteExisting = String(req.body?.overwriteExisting ?? '') === '1';

      let selectedSheets: string[] | undefined;
      if (typeof req.body?.selectedSheets === 'string' && req.body.selectedSheets.trim()) {
        try {
          const parsed = JSON.parse(req.body.selectedSheets);
          if (Array.isArray(parsed)) {
            selectedSheets = parsed.map((s) => String(s));
          }
        } catch {
          // ignore malformed filter
        }
      }

      const preview = await parseAttendanceExcelBuffer(req.file.buffer, originalName, {
        attendanceDate,
        meetingNumber,
        dateMode,
        overwriteExisting,
        selectedSheets,
        getPointsForStatus: getAttendancePoints,
      });

      res.json(preview);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post('/import/attendance/flexible-commit', (req: AuthedRequest, res) => {
  const fileName = String(req.body?.fileName ?? 'absensi.xlsx').trim() || 'absensi.xlsx';
  const rawDate = String(req.body?.attendanceDate ?? '').trim();
  const attendanceDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : getJakartaDateString();
  const overwriteExisting = Boolean(req.body?.overwriteExisting);
  const dateMode =
    String(req.body?.dateMode ?? 'weekly_offset') === 'single_date'
      ? 'single_date'
      : 'weekly_offset';
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];

  if (rows.length === 0) {
    res.status(400).json({ error: 'Tidak ada data absensi untuk disimpan.' });
    return;
  }

  const importId = crypto.randomUUID();
  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const affectedStudents = new Set<string>();
  const weeksSet = new Set<number>();

  try {
    withTransaction(() => {
      for (const r of rows) {
        const studentId = String(r?.student_id ?? '').trim();
        const classId = String(r?.class_id ?? '').trim();
        const entries = Array.isArray(r?.entries) ? r.entries : [];

        if (!studentId || !classId || entries.length === 0) {
          continue;
        }

        let studentPointsChanged = false;

        for (const entry of entries) {
          const action = String(entry?.action ?? '');
          if (action !== 'insert' && action !== 'update') {
            if (action === 'skip_duplicate') skippedCount++;
            continue;
          }

          const weekNum = Math.floor(Number(entry?.week ?? 0));
          const status = String(entry?.status ?? '').trim() as AttendanceStatus;
          if (
            !Number.isSafeInteger(weekNum) ||
            weekNum < 1 ||
            !['hadir', 'izin', 'sakit', 'alpha'].includes(status)
          ) {
            continue;
          }

          const rawEntryDate = String(entry?.attendanceDate ?? '').trim();
          const entryDate = /^\d{4}-\d{2}-\d{2}$/.test(rawEntryDate)
            ? rawEntryDate
            : dateMode === 'weekly_offset'
              ? addDaysIso(attendanceDate, (weekNum - 1) * 7)
              : attendanceDate;

          const existing = db
            .prepare(
              `SELECT id, status FROM attendance WHERE student_id = ? AND attendance_date = ? AND meeting_number = ?`
            )
            .get(studentId, entryDate, weekNum) as
            | { id: string; status: AttendanceStatus }
            | undefined;

          const refId = `${entryDate}:m${weekNum}`;

          if (!existing) {
            const ins = db
              .prepare(`
                INSERT OR IGNORE INTO attendance (id, student_id, class_id, attendance_date, meeting_number, status, source, import_id, recorded_by)
                VALUES (?, ?, ?, ?, ?, ?, 'excel', ?, ?)
              `)
              .run(
                crypto.randomUUID(),
                studentId,
                classId,
                entryDate,
                weekNum,
                status,
                importId,
                req.auth!.profileId
              );

            if (ins.changes > 0) {
              insertedCount++;
              weeksSet.add(weekNum);
              affectedStudents.add(studentId);
              const pts = getAttendancePoints(status);
              if (pts !== 0) {
                db.prepare(`
                  INSERT OR IGNORE INTO point_transactions (id, student_id, amount, source, description, reference_type, reference_id, admin_id)
                  VALUES (?, ?, ?, 'attendance', ?, 'attendance', ?, ?)
                `).run(
                  crypto.randomUUID(),
                  studentId,
                  pts,
                  `Kehadiran Impor Excel Minggu/Pertemuan ${weekNum} (${entryDate}) — ${status.toUpperCase()}`,
                  refId,
                  req.auth!.profileId
                );
                studentPointsChanged = true;
              }
            }
          } else if (overwriteExisting && existing.status !== status) {
            db.prepare(`
              UPDATE attendance
              SET status = ?, source = 'excel', import_id = ?, updated_at = datetime('now')
              WHERE id = ?
            `).run(status, importId, existing.id);

            updatedCount++;
            weeksSet.add(weekNum);
            affectedStudents.add(studentId);

            const delta = getAttendancePoints(status) - getAttendancePoints(existing.status);
            if (delta !== 0) {
              db.prepare(`
                INSERT INTO point_transactions (id, student_id, amount, source, description, reference_type, reference_id, admin_id)
                VALUES (?, ?, ?, 'adjustment', ?, 'attendance_adjust', ?, ?)
              `).run(
                crypto.randomUUID(),
                studentId,
                delta,
                `Pembaruan impor absensi Minggu/Pertemuan ${weekNum} (${entryDate}): ${existing.status.toUpperCase()} → ${status.toUpperCase()}`,
                `${refId}:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`,
                req.auth!.profileId
              );
              studentPointsChanged = true;
            }
          } else {
            skippedCount++;
          }
        }

        if (studentPointsChanged) {
          recalculateStudentTotals(studentId);
        }
      }

      const totalCommitted = insertedCount + updatedCount;
      if (totalCommitted === 0) {
        throw new Error('NO_ATTENDANCE_COMMITTED');
      }

      const summaryPayload = {
        attendanceDate,
        dateMode,
        overwriteExisting,
        insertedCount,
        updatedCount,
        skippedCount,
        affectedStudents: affectedStudents.size,
        weeksCount: weeksSet.size,
      };

      db.prepare(`
        INSERT INTO excel_import_history (id, import_type, file_name, total_rows, matched_rows, skipped_rows, error_rows, summary_json, imported_by)
        VALUES (?, 'attendance', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        importId,
        fileName,
        rows.length,
        totalCommitted,
        skippedCount,
        rows.filter((r: any) => r?.matchState === 'invalid' || r?.matchState === 'not_found').length,
        JSON.stringify(summaryPayload),
        req.auth!.profileId
      );

      createNotification(
        req.auth!.profileId,
        'Impor Absensi Excel Berhasil',
        `${totalCommitted} catatan absensi (${affectedStudents.size} mahasiswa, ${weeksSet.size} minggu/pertemuan) berhasil diimpor dari ${fileName}.`,
        'import'
      );

      logAudit(req.auth!.profileId, 'EXCEL_IMPORT_ATTENDANCE', 'excel_import_history', importId, {
        fileName,
        ...summaryPayload,
      });
    });
  } catch (err: any) {
    if (err?.message === 'NO_ATTENDANCE_COMMITTED') {
      res.status(400).json({ error: 'Tidak ada data absensi baru atau pembaruan untuk disimpan.' });
      return;
    }
    throw err;
  }

  res.json({
    ok: true,
    importId,
    summary: {
      insertedCount,
      updatedCount,
      skippedCount,
      affectedStudents: affectedStudents.size,
      weeksCount: weeksSet.size,
      totalCommitted: insertedCount + updatedCount,
    },
  });
});

// ---------------------------------------------------------------------------
// STUDENT DATA EXCEL IMPORT (HES ONLY + CELL COLOR STATUS + DEDUPLICATION)
// ---------------------------------------------------------------------------
adminRouter.post('/import/students/preview', uploadMemory.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'File Excel (.xlsx / .xls) wajib diunggah.' });
      return;
    }

    const originalName = String(req.file.originalname || 'mahasiswa.xlsx');
    const lowerName = originalName.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
      res.status(400).json({ error: 'Format file tidak didukung. Unggah file Excel (.xlsx atau .xls).' });
      return;
    }

    let selectedSheets: string[] | undefined;
    if (typeof req.body?.selectedSheets === 'string' && req.body.selectedSheets.trim()) {
      try {
        const parsed = JSON.parse(req.body.selectedSheets);
        if (Array.isArray(parsed)) {
          selectedSheets = parsed.map((s) => String(s));
        }
      } catch {
        // Ignore malformed selectedSheets filter
      }
    }

    const preview = await parseStudentExcelBuffer(req.file.buffer, originalName, { selectedSheets });
    res.json(preview);
  } catch (err) {
    next(err);
  }
});

function addDaysToIsoDate(isoDate: string, days: number): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return getJakartaDateString();
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + days * 86400000;
  return new Date(utc).toISOString().slice(0, 10);
}

adminRouter.post('/import/students/commit', (req: AuthedRequest, res) => {
  const fileName = String(req.body?.fileName ?? 'data_mahasiswa.xlsx').trim() || 'data_mahasiswa.xlsx';
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const syncAttendance = Boolean(req.body?.syncAttendance);
  const rawBaseDate = String(req.body?.attendanceStartDate ?? '').trim();
  const baseAttendanceDate = /^\d{4}-\d{2}-\d{2}$/.test(rawBaseDate)
    ? rawBaseDate
    : getJakartaDateString();

  if (rows.length === 0) {
    res.status(400).json({ error: 'Tidak ada data baris untuk diproses.' });
    return;
  }

  const firstHesSheet = rows.find((r: any) => r?.isHes && r?.sheetName)?.sheetName;

  let createdTotal = 0;
  let createdAktif = 0;
  let createdLulus = 0;
  let createdAfk = 0;
  let skippedDuplicate = 0;
  let skippedNonHes = 0;
  let invalidCount = 0;
  let attendanceSynced = 0;
  let targetProgramName = 'HES';
  let targetClassName = 'HES-3B';
  const importId = crypto.randomUUID();

  withTransaction(() => {
    // Resolve or ensure Prodi HES & single active class
    const targetInfo = resolveHesTargetAssignment(
      typeof firstHesSheet === 'string' ? firstHesSheet : undefined
    );
    let studyProgramId = targetInfo.studyProgramId;
    let classId = targetInfo.classId;
    targetProgramName = targetInfo.studyProgramCode;
    targetClassName = targetInfo.className;

    if (!studyProgramId) {
      studyProgramId = crypto.randomUUID();
      db.prepare(`
        INSERT INTO study_programs (id, code, name, description)
        VALUES (?, 'HES', 'Hukum Ekonomi Syariah', 'Program Studi Hukum Ekonomi Syariah')
      `).run(studyProgramId);
    }

    if (!classId) {
      classId = crypto.randomUUID();
      db.prepare(`
        INSERT INTO classes (id, study_program_id, name, academic_year, description)
        VALUES (?, ?, ?, '2026/2027', 'Kelas aktif Program Studi HES')
      `).run(classId, studyProgramId, targetClassName);
    }

    // Load authoritative existing NIMs, names, and usernames to prevent any duplication
    const existingStudents = db
      .prepare(`SELECT nim, full_name FROM students`)
      .all() as Array<{ nim: string; full_name: string }>;
    const existingProfiles = db
      .prepare(`SELECT username FROM profiles`)
      .all() as Array<{ username: string }>;

    const usedNims = new Set<string>(
      existingStudents.map((s) => normalizeStudentNimKey(s.nim).toLowerCase())
    );
    for (const p of existingProfiles) {
      usedNims.add(normalizeStudentNimKey(p.username).toLowerCase());
    }
    const usedNames = new Set<string>(
      existingStudents.map((s) => normalizeStudentNameKey(s.full_name))
    );

    for (const rawRow of rows) {
      const actionState = String(rawRow?.actionState ?? '');
      const isHes = Boolean(rawRow?.isHes);
      const nim = normalizeStudentNimKey(String(rawRow?.nim ?? ''));
      const fullName = String(rawRow?.fullName ?? '').trim().replace(/\s+/g, ' ');

      if (!isHes || actionState === 'skipped_non_hes') {
        skippedNonHes++;
        continue;
      }
      if (!nim || !fullName || actionState === 'invalid') {
        invalidCount++;
        continue;
      }
      if (actionState === 'skipped_duplicate') {
        skippedDuplicate++;
        continue;
      }

      const nimKey = nim.toLowerCase();
      const nameKey = normalizeStudentNameKey(fullName);

      if (usedNims.has(nimKey) || usedNames.has(nameKey)) {
        skippedDuplicate++;
        continue;
      }

      const rawStatus = String(rawRow?.status ?? 'netral').trim();
      const status: StudentStatus = ['netral', 'hijau', 'merah'].includes(rawStatus)
        ? (rawStatus as StudentStatus)
        : 'netral';

      const profileId = crypto.randomUUID();
      const studentId = crypto.randomUUID();
      const passwordHash = hashPasswordSync(nim);

      db.prepare(`
        INSERT INTO profiles (id, username, full_name, email, password_hash, role)
        VALUES (?, ?, ?, NULL, ?, 'student')
      `).run(profileId, nim, fullName, passwordHash);

      db.prepare(`
        INSERT INTO students (id, profile_id, nim, full_name, study_program_id, class_id, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(studentId, profileId, nim, fullName, studyProgramId, classId, status);

      db.prepare(`
        INSERT INTO login_streaks (id, student_id, current_streak, best_streak, total_login_days)
        VALUES (?, ?, 0, 0, 0)
      `).run(crypto.randomUUID(), studentId);

      if (status !== 'netral') {
        db.prepare(`
          INSERT INTO student_status_history (id, student_id, previous_status, new_status, reason, source, changed_by)
          VALUES (?, ?, 'netral', ?, 'Deteksi warna label Excel saat impor data mahasiswa', 'excel', ?)
        `).run(crypto.randomUUID(), studentId, status, req.auth!.profileId);
      }

      // Optional initial weekly attendance sync (Minggu ke-1 .. Minggu ke-9)
      if (syncAttendance && Array.isArray(rawRow?.attendanceWeeks)) {
        let studentPointChanged = false;
        for (const wk of rawRow.attendanceWeeks) {
          const weekNum = Math.round(Number(wk?.week ?? 0));
          const attStatus = String(wk?.status ?? '').trim() as AttendanceStatus;
          if (
            !Number.isSafeInteger(weekNum) ||
            weekNum < 1 ||
            !['hadir', 'izin', 'sakit', 'alpha'].includes(attStatus)
          ) {
            continue;
          }

          const attDate = addDaysToIsoDate(baseAttendanceDate, (weekNum - 1) * 7);
          const refId = `${attDate}:m${weekNum}`;

          const attRes = db
            .prepare(`
              INSERT OR IGNORE INTO attendance (id, student_id, class_id, attendance_date, meeting_number, status, source, import_id, recorded_by)
              VALUES (?, ?, ?, ?, ?, ?, 'excel', ?, ?)
            `)
            .run(
              crypto.randomUUID(),
              studentId,
              classId,
              attDate,
              weekNum,
              attStatus,
              importId,
              req.auth!.profileId
            );

          if (attRes.changes > 0) {
            attendanceSynced++;
            const pts = getAttendancePoints(attStatus);
            if (pts !== 0) {
              db.prepare(`
                INSERT OR IGNORE INTO point_transactions (id, student_id, amount, source, description, reference_type, reference_id, admin_id)
                VALUES (?, ?, ?, 'attendance', ?, 'attendance', ?, ?)
              `).run(
                crypto.randomUUID(),
                studentId,
                pts,
                `Sinkronisasi awal Minggu ke-${weekNum} (${attDate}) — ${attStatus.toUpperCase()}`,
                refId,
                req.auth!.profileId
              );
              studentPointChanged = true;
            }
          }
        }
        if (studentPointChanged) {
          recalculateStudentTotals(studentId);
        }
      }

      usedNims.add(nimKey);
      usedNames.add(nameKey);
      createdTotal++;
      if (status === 'netral') createdAktif++;
      else if (status === 'hijau') createdLulus++;
      else if (status === 'merah') createdAfk++;
    }

    const skippedTotal = skippedDuplicate + skippedNonHes + invalidCount;
    const summaryPayload = {
      totalProcessed: rows.length,
      createdTotal,
      createdAktif,
      createdLulus,
      createdAfk,
      skippedTotal,
      skippedDuplicate,
      skippedNonHes,
      invalidCount,
      attendanceSynced,
      targetProgram: targetProgramName,
      targetClass: targetClassName,
    };

    db.prepare(`
      INSERT INTO excel_import_history (id, import_type, file_name, total_rows, matched_rows, skipped_rows, error_rows, summary_json, imported_by)
      VALUES (?, 'students', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      importId,
      fileName,
      rows.length,
      createdTotal,
      skippedTotal,
      invalidCount,
      JSON.stringify(summaryPayload),
      req.auth!.profileId
    );

    createNotification(
      req.auth!.profileId,
      'Impor Data Mahasiswa Excel Selesai',
      `${createdTotal} akun mahasiswa Prodi ${targetProgramName} (${targetClassName}) berhasil dibuat dari ${fileName}.`,
      'import'
    );

    logAudit(req.auth!.profileId, 'EXCEL_IMPORT_STUDENTS', 'excel_import_history', importId, summaryPayload);
  });

  const skippedTotal = skippedDuplicate + skippedNonHes + invalidCount;

  res.json({
    ok: true,
    importId,
    targetProgram: targetProgramName,
    targetClass: targetClassName,
    summary: {
      totalProcessed: rows.length,
      createdTotal,
      createdAktif,
      createdLulus,
      createdAfk,
      skippedTotal,
      skippedDuplicate,
      skippedNonHes,
      invalidCount,
      attendanceSynced,
    },
  });
});

adminRouter.get('/import/history', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT eih.*, p.full_name AS imported_by_name
      FROM excel_import_history eih
      LEFT JOIN profiles p ON p.id = eih.imported_by
      ORDER BY eih.created_at DESC
      LIMIT 100
    `)
    .all();
  res.json({
    history: rows.map((r) => ({
      ...r,
      summary: (() => {
        try {
          return JSON.parse(String(r.summary_json || '{}'));
        } catch {
          return {};
        }
      })(),
    })),
  });
});

// ---------------------------------------------------------------------------
// POINTS MANAGEMENT
// ---------------------------------------------------------------------------
adminRouter.get('/points', (req, res) => {
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const source = String(req.query.source ?? '').trim();
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
  const offset = (page - 1) * limit;

  const filters: string[] = [];
  const params: Array<string | number | null> = [];

  if (search) {
    filters.push(`(LOWER(s.full_name) LIKE ? OR LOWER(s.nim) LIKE ? OR LOWER(pt.description) LIKE ?)`);
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (source) {
    filters.push(`pt.source = ?`);
    params.push(source);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const totalRow = db
    .prepare(`
      SELECT COUNT(*) AS c
      FROM point_transactions pt
      JOIN students s ON s.id = pt.student_id
      ${where}
    `)
    .get(...params) as { c: number };

  const rows = db
    .prepare(`
      SELECT pt.*, s.full_name AS student_name, s.nim, c.name AS class_name, p.full_name AS admin_name
      FROM point_transactions pt
      JOIN students s ON s.id = pt.student_id
      JOIN classes c ON c.id = s.class_id
      LEFT JOIN profiles p ON p.id = pt.admin_id
      ${where}
      ORDER BY pt.created_at DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  res.json({
    transactions: rows,
    pagination: {
      page,
      limit,
      total: Number(totalRow.c),
      totalPages: Math.max(1, Math.ceil(Number(totalRow.c) / limit)),
    },
  });
});

adminRouter.post('/points/award', (req: AuthedRequest, res) => {
  const targetType = String(req.body?.targetType ?? 'single'); // single | selected | class | study_program
  const targetIds = Array.isArray(req.body?.targetIds) ? req.body.targetIds.map(String) : [];
  const source = String(req.body?.source ?? 'bonus');
  const description = String(req.body?.description ?? '').trim();
  const amount = Math.round(Number(req.body?.amount ?? 0));

  if (!['question', 'critical_question', 'discussion', 'bonus', 'adjustment'].includes(source)) {
    res.status(400).json({ error: 'Sumber poin tidak valid.' });
    return;
  }
  if (!description || amount === 0) {
    res.status(400).json({ error: 'Keterangan dan jumlah poin (tidak nol) wajib diisi.' });
    return;
  }

  let students: Array<{ id: string; profile_id: string; full_name: string }> = [];
  if (targetType === 'single' || targetType === 'selected') {
    if (targetIds.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu mahasiswa.' });
      return;
    }
    const placeholders = targetIds.map(() => '?').join(',');
    students = db
      .prepare(`SELECT id, profile_id, full_name FROM students WHERE id IN (${placeholders})`)
      .all(...targetIds) as Array<{ id: string; profile_id: string; full_name: string }>;
  } else if (targetType === 'class' && targetIds[0]) {
    students = db
      .prepare(`SELECT id, profile_id, full_name FROM students WHERE class_id = ?`)
      .all(targetIds[0]) as Array<{ id: string; profile_id: string; full_name: string }>;
  } else if (targetType === 'study_program' && targetIds[0]) {
    students = db
      .prepare(`SELECT id, profile_id, full_name FROM students WHERE study_program_id = ?`)
      .all(targetIds[0]) as Array<{ id: string; profile_id: string; full_name: string }>;
  }

  if (students.length === 0) {
    res.status(404).json({ error: 'Tidak ada mahasiswa target ditemukan.' });
    return;
  }

  withTransaction(() => {
    for (const s of students) {
      db.prepare(`
        INSERT INTO point_transactions (id, student_id, amount, source, description, admin_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(crypto.randomUUID(), s.id, amount, source, description, req.auth!.profileId);
      recalculateStudentTotals(s.id);
      createNotification(
        s.profile_id,
        amount > 0 ? `+${amount} Poin Akademik` : `Penyesuaian ${amount} Poin`,
        `${description} (${amount > 0 ? `+${amount}` : amount} poin).`,
        'points'
      );
    }
    logAudit(req.auth!.profileId, 'AWARD_POINTS', targetType, targetIds.join(','), {
      source,
      amount,
      description,
      count: students.length,
    });
  });

  res.json({ ok: true, affectedCount: students.length });
});

adminRouter.post('/points/adjust', (req: AuthedRequest, res) => {
  const transactionId = String(req.body?.transactionId ?? '').trim();
  const reason = String(req.body?.reason ?? '').trim();
  if (!transactionId || !reason) {
    res.status(400).json({ error: 'ID transaksi dan alasan pembatalan/penyesuaian wajib diisi.' });
    return;
  }

  const orig = db
    .prepare(`SELECT * FROM point_transactions WHERE id = ?`)
    .get(transactionId) as
    | { id: string; student_id: string; amount: number; description: string }
    | undefined;

  if (!orig) {
    res.status(404).json({ error: 'Transaksi poin tidak ditemukan.' });
    return;
  }

  withTransaction(() => {
    const reversalAmount = -orig.amount;
    db.prepare(`
      INSERT INTO point_transactions (id, student_id, amount, source, description, reference_type, reference_id, admin_id)
      VALUES (?, ?, ?, 'adjustment', ?, 'reversal', ?, ?)
    `).run(
      crypto.randomUUID(),
      orig.student_id,
      reversalAmount,
      `Pembatalan transaksi "${orig.description}": ${reason}`,
      orig.id,
      req.auth!.profileId
    );
    recalculateStudentTotals(orig.student_id);
    logAudit(req.auth!.profileId, 'REVERSE_POINT_TRANSACTION', 'point_transaction', orig.id, {
      reversalAmount,
      reason,
    });
  });

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// SYSTEM SETTINGS & AUDIT LOGS
// ---------------------------------------------------------------------------
adminRouter.get('/settings', (_req, res) => {
  res.json({ settings: getSystemSettings() });
});

adminRouter.put('/settings', (req: AuthedRequest, res) => {
  const { points, exp, levels } = req.body ?? {};
  if (!points || !exp || !Array.isArray(levels)) {
    res.status(400).json({ error: 'Format pengaturan tidak valid.' });
    return;
  }

  withTransaction(() => {
    const upsert = db.prepare(`
      INSERT INTO system_settings (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `);
    upsert.run('points', JSON.stringify(points));
    upsert.run('exp', JSON.stringify(exp));
    upsert.run('levels', JSON.stringify(levels));

    // Recalculate all student levels if thresholds changed
    const allStudents = db.prepare(`SELECT id FROM students`).all() as Array<{ id: string }>;
    for (const s of allStudents) {
      recalculateStudentTotals(s.id);
    }

    logAudit(req.auth!.profileId, 'UPDATE_SYSTEM_SETTINGS', 'system_settings', 'all');
  });

  res.json({ ok: true, settings: getSystemSettings() });
});

adminRouter.get('/audit-logs', (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 25)));
  const offset = (page - 1) * limit;

  const total = Number((db.prepare(`SELECT COUNT(*) AS c FROM audit_logs`).get() as { c: number }).c);
  const rows = db
    .prepare(`
      SELECT al.*, p.full_name AS actor_name
      FROM audit_logs al
      LEFT JOIN profiles p ON p.id = al.actor_profile_id
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
    `)
    .all(limit, offset);

  res.json({
    logs: rows,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

// Optional starter curriculum template loader (explicitly triggered by Admin in Settings)
adminRouter.post('/seed-template', (req: AuthedRequest, res) => {
  const existingPrograms = Number((db.prepare(`SELECT COUNT(*) AS c FROM study_programs`).get() as { c: number }).c);
  if (existingPrograms > 0) {
    res.status(409).json({ error: 'Database sudah memiliki program studi. Template hanya tersedia untuk workspace kosong.' });
    return;
  }

  withTransaction(() => {
    const tiId = crypto.randomUUID();
    const siId = crypto.randomUUID();
    db.prepare(`INSERT INTO study_programs (id, code, name, description) VALUES (?, 'TI', 'Teknik Informatika', 'Program Studi Teknik Informatika & Rekayasa Perangkat Lunak')`).run(tiId);
    db.prepare(`INSERT INTO study_programs (id, code, name, description) VALUES (?, 'SI', 'Sistem Informasi', 'Program Studi Sistem Informasi & Analitika Bisnis')`).run(siId);

    const ti2a = crypto.randomUUID();
    const ti2b = crypto.randomUUID();
    const si2a = crypto.randomUUID();
    db.prepare(`INSERT INTO classes (id, study_program_id, name, academic_year) VALUES (?, ?, 'Teknik Informatika 2A', '2026/2027')`).run(ti2a, tiId);
    db.prepare(`INSERT INTO classes (id, study_program_id, name, academic_year) VALUES (?, ?, 'Teknik Informatika 2B', '2026/2027')`).run(ti2b, tiId);
    db.prepare(`INSERT INTO classes (id, study_program_id, name, academic_year) VALUES (?, ?, 'Sistem Informasi 2A', '2026/2027')`).run(si2a, siId);

    const sampleStudents = [
      { nim: '230101001', name: 'Azril Al Afriza', prodi: tiId, cls: ti2a, status: 'hijau' },
      { nim: '230101002', name: 'Nadia Putri Maharani', prodi: tiId, cls: ti2a, status: 'netral' },
      { nim: '230101003', name: 'Raka Pratama Wijaya', prodi: tiId, cls: ti2a, status: 'netral' },
      { nim: '230101004', name: 'Siti Rahma Aulia', prodi: tiId, cls: ti2b, status: 'netral' },
      { nim: '230201001', name: 'Dimas Aditya Saputra', prodi: siId, cls: si2a, status: 'netral' },
      { nim: '230201002', name: 'Fajar Ramadhan', prodi: siId, cls: si2a, status: 'merah' },
    ];

    for (const st of sampleStudents) {
      const pid = crypto.randomUUID();
      const sid = crypto.randomUUID();
      db.prepare(`INSERT INTO profiles (id, username, full_name, password_hash, role) VALUES (?, ?, ?, ?, 'student')`).run(
        pid,
        st.nim,
        st.name,
        hashPasswordSync(st.nim)
      );
      db.prepare(`INSERT INTO students (id, profile_id, nim, full_name, study_program_id, class_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        sid,
        pid,
        st.nim,
        st.name,
        st.prodi,
        st.cls,
        st.status
      );
      db.prepare(`INSERT INTO login_streaks (id, student_id, current_streak, best_streak, total_login_days) VALUES (?, ?, 0, 0, 0)`).run(
        crypto.randomUUID(),
        sid
      );
    }

    const materials = [
      { order: 1, title: 'Pengenalan Materi & Lingkungan Kerja', topic: 'Algoritma & Pemrograman' },
      { order: 2, title: 'Dasar-Dasar Pemrograman', topic: 'Algoritma & Pemrograman' },
      { order: 3, title: 'Variabel dan Tipe Data', topic: 'Algoritma & Pemrograman' },
      { order: 4, title: 'Percabangan dan Logika Kondisi', topic: 'Algoritma & Pemrograman' },
    ];
    for (const m of materials) {
      const mid = crypto.randomUUID();
      db.prepare(`
        INSERT INTO materials (id, title, description, topic, drive_url, order_index, published_at, is_published, created_by)
        VALUES (?, ?, ?, ?, 'https://drive.google.com', ?, ?, 1, ?)
      `).run(mid, m.title, `Modul pertemuan ke-${m.order}: ${m.title}`, m.topic, m.order, getJakartaDateString(), req.auth!.profileId);
      db.prepare(`INSERT INTO material_targets (id, material_id, study_program_id, class_id) VALUES (?, ?, ?, ?)`).run(
        crypto.randomUUID(),
        mid,
        tiId,
        ti2a
      );
    }

    const assignId = crypto.randomUUID();
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16);
    db.prepare(`
      INSERT INTO assignments (id, title, description, instructions, deadline, max_points, created_by)
      VALUES (?, 'Praktikum 1: Struktur Kontrol & Percabangan', 'Buat program studi kasus manajemen nilai mahasiswa menggunakan percabangan.', 'Unggah file source code (.zip/.pdf) atau cantumkan link Google Drive.', ?, 100, ?)
    `).run(assignId, nextWeek, req.auth!.profileId);
    db.prepare(`INSERT INTO assignment_targets (id, assignment_id, study_program_id, class_id) VALUES (?, ?, ?, ?)`).run(
      crypto.randomUUID(),
      assignId,
      tiId,
      ti2a
    );

    logAudit(req.auth!.profileId, 'SEED_STARTER_TEMPLATE', 'system', 'template');
  });

  res.json({ ok: true, message: 'Struktur program studi, kelas, mahasiswa awal, materi, dan tugas contoh berhasil dimuat.' });
});

// ---------------------------------------------------------------------------
// ADMIN DATA EXPORT (EXCEL MULTI-SHEET & JSON BACKUP)
// ---------------------------------------------------------------------------
adminRouter.get('/export/summary', (req, res) => {
  const filters = normalizeExportFilters(req.query as Record<string, any>);
  const counts = getExportDatasetCounts(filters);
  res.json({ counts, filters });
});

adminRouter.post('/export', async (req: AuthedRequest, res, next) => {
  try {
    const rawDatasets: string[] = Array.isArray(req.body?.datasets)
      ? req.body.datasets.map((item: unknown) => String(item))
      : [];
    const allowedSet = new Set<string>(EXPORT_DATASET_KEYS);
    const datasets: ExportDatasetKey[] = Array.from(
      new Set<ExportDatasetKey>(
        rawDatasets.filter((d: string): d is ExportDatasetKey => allowedSet.has(d))
      )
    );

    if (datasets.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu jenis data untuk diekspor.' });
      return;
    }

    const format = String(req.body?.format ?? 'xlsx').toLowerCase() === 'json' ? 'json' : 'xlsx';
    const filters = normalizeExportFilters(req.body ?? {});
    const baseName = buildExportFileBaseName();

    const actor = db
      .prepare(`SELECT full_name FROM profiles WHERE id = ?`)
      .get(req.auth!.profileId) as { full_name?: string } | undefined;
    const exportedByName = actor?.full_name ?? 'Administrator';

    if (format === 'json') {
      const dataMap = queryExportDatasets(datasets, filters);
      logAudit(req.auth!.profileId, 'EXPORT_ALL_DATA', 'export', 'json', {
        datasets,
        filters,
        sheets: Object.keys(dataMap),
      });
      const payload = JSON.stringify(
        {
          application: 'IT AZRIL CLAS',
          exportedAtWib: getJakartaDateTimeString(),
          exportedBy: exportedByName,
          filters,
          datasets: dataMap,
        },
        null,
        2
      );
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.json"`);
      res.send(payload);
      return;
    }

    const { buffer, dataMap } = await buildExportExcelBuffer(datasets, filters, exportedByName);
    logAudit(req.auth!.profileId, 'EXPORT_ALL_DATA', 'export', 'xlsx', {
      datasets,
      filters,
      sheets: Object.keys(dataMap),
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// ADMIN PER-CLASS ASSIGNMENT MATRIX (WHO SUBMITTED / NOT SUBMITTED PER TASK)
// ---------------------------------------------------------------------------
adminRouter.get('/assignments/class-matrix', (req, res) => {
  const requestedClassId = String(req.query.classId ?? '').trim();

  const classes = db
    .prepare(`
      SELECT c.id, c.name, c.study_program_id, sp.name AS study_program_name, sp.code AS study_program_code
      FROM classes c
      JOIN study_programs sp ON sp.id = c.study_program_id
      ORDER BY sp.name ASC, c.name ASC
    `)
    .all() as Array<{
      id: string;
      name: string;
      study_program_id: string;
      study_program_name: string;
      study_program_code: string;
    }>;

  if (classes.length === 0) {
    res.json({
      classes: [],
      selectedClass: null,
      assignments: [],
      students: [],
      submissions: [],
    });
    return;
  }

  const selectedClass =
    (requestedClassId ? classes.find((c) => c.id === requestedClassId) : undefined) ?? classes[0];

  const students = db
    .prepare(`
      SELECT id, nim, full_name, status
      FROM students
      WHERE class_id = ?
      ORDER BY full_name ASC, nim ASC
    `)
    .all(selectedClass.id);

  const rawAssignments = db
    .prepare(`
      SELECT a.id, a.title, a.deadline, a.max_points, a.created_at
      FROM assignments a
      JOIN assignment_targets at ON at.assignment_id = a.id
      WHERE at.class_id = ?
      ORDER BY a.created_at ASC, a.deadline ASC
    `)
    .all(selectedClass.id) as Array<{
      id: string;
      title: string;
      deadline: string;
      max_points: number;
      created_at: string;
    }>;

  const assignments = rawAssignments.map((a, index) => ({
    ...a,
    number: index + 1,
    label: `Tugas ${index + 1}`,
  }));

  const submissions = db
    .prepare(`
      SELECT sub.id AS submission_id,
             sub.assignment_id,
             sub.student_id,
             sub.status,
             sub.score,
             sub.awarded_points,
             sub.admin_notes,
             sub.answer_text,
             sub.file_url,
             sub.file_name,
             sub.drive_link,
             sub.submitted_at
      FROM submissions sub
      JOIN students s ON s.id = sub.student_id
      JOIN assignment_targets at ON at.assignment_id = sub.assignment_id AND at.class_id = s.class_id
      WHERE s.class_id = ?
    `)
    .all(selectedClass.id);

  res.json({
    classes,
    selectedClass,
    assignments,
    students,
    submissions,
  });
});

// ---------------------------------------------------------------------------
// WRAPPED (PERSONAL STUDENT RECAP BOOK — ADMIN PUBLISH & MANAGEMENT)
// ---------------------------------------------------------------------------
adminRouter.get('/wrapped', (_req, res) => {
  const editions = db
    .prepare(`
      SELECT e.*,
             p.full_name AS published_by_name,
             (SELECT COUNT(*) FROM wrapped_student_snapshots ws WHERE ws.edition_id = e.id AND ws.opened_at IS NOT NULL) AS opened_count
      FROM wrapped_editions e
      LEFT JOIN profiles p ON p.id = e.published_by
      ORDER BY e.published_at DESC
      LIMIT 30
    `)
    .all() as Array<Record<string, any>>;

  const totalStudentsRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM students`)
    .get() as { cnt: number };

  res.json({
    editions: editions.map((e) => ({
      id: String(e.id),
      title: String(e.title),
      period_label: String(e.period_label ?? ''),
      admin_message: String(e.admin_message ?? ''),
      scope_type: String(e.scope_type),
      scope_target_id: e.scope_target_id ? String(e.scope_target_id) : null,
      scope_label: String(e.scope_label),
      student_count: Number(e.student_count ?? 0),
      opened_count: Number(e.opened_count ?? 0),
      is_active: Boolean(e.is_active),
      published_by_name: String(e.published_by_name ?? 'Administrator'),
      published_at: String(e.published_at),
    })),
    totalStudents: Number(totalStudentsRow?.cnt ?? 0),
  });
});

adminRouter.post('/wrapped/publish', (req: AuthedRequest, res) => {
  const rawTitle = String(req.body?.title ?? '').trim();
  const title = rawTitle || `Wrapped IT AZRIL CLAS ${new Date().getFullYear()}`;
  const periodLabel = String(req.body?.periodLabel ?? '').trim().slice(0, 80);
  const adminMessage = String(req.body?.adminMessage ?? '').trim().slice(0, 600);
  const rawScopeType = String(req.body?.scopeType ?? 'all').trim();
  const scopeType: 'all' | 'study_program' | 'class' =
    rawScopeType === 'study_program' || rawScopeType === 'class' ? rawScopeType : 'all';
  const scopeTargetId = String(req.body?.scopeTargetId ?? '').trim() || null;

  if (title.length > 120) {
    res.status(400).json({ error: 'Judul Wrapped maksimal 120 karakter.' });
    return;
  }

  let scopeLabel = 'Semua Mahasiswa';
  let targetStudents: Array<{ id: string; profile_id: string }> = [];

  if (scopeType === 'study_program') {
    if (!scopeTargetId) {
      res.status(400).json({ error: 'Pilih Program Studi terlebih dahulu.' });
      return;
    }
    const prodi = db
      .prepare(`SELECT id, name FROM study_programs WHERE id = ?`)
      .get(scopeTargetId) as { id: string; name: string } | undefined;
    if (!prodi) {
      res.status(404).json({ error: 'Program Studi tidak ditemukan.' });
      return;
    }
    scopeLabel = `Prodi ${prodi.name}`;
    targetStudents = db
      .prepare(`SELECT id, profile_id FROM students WHERE study_program_id = ?`)
      .all(scopeTargetId) as Array<{ id: string; profile_id: string }>;
  } else if (scopeType === 'class') {
    if (!scopeTargetId) {
      res.status(400).json({ error: 'Pilih Kelas terlebih dahulu.' });
      return;
    }
    const cls = db
      .prepare(`SELECT id, name FROM classes WHERE id = ?`)
      .get(scopeTargetId) as { id: string; name: string } | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    scopeLabel = `Kelas ${cls.name}`;
    targetStudents = db
      .prepare(`SELECT id, profile_id FROM students WHERE class_id = ?`)
      .all(scopeTargetId) as Array<{ id: string; profile_id: string }>;
  } else {
    targetStudents = db
      .prepare(`SELECT id, profile_id FROM students`)
      .all() as Array<{ id: string; profile_id: string }>;
  }

  if (targetStudents.length === 0) {
    res.status(400).json({ error: 'Belum ada mahasiswa pada cakupan yang dipilih.' });
    return;
  }

  const adminProfile = db
    .prepare(`SELECT full_name FROM profiles WHERE id = ?`)
    .get(req.auth!.profileId) as { full_name?: string } | undefined;
  const publishedByName = String(adminProfile?.full_name ?? 'Dosen / Administrator');
  const publishedAt = getJakartaDateTimeString();
  const editionId = crypto.randomUUID();
  let createdCount = 0;

  withTransaction(() => {
    db.prepare(`
      INSERT INTO wrapped_editions (
        id, title, period_label, admin_message, scope_type, scope_target_id, scope_label, student_count, is_active, published_by, published_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      editionId,
      title,
      periodLabel,
      adminMessage,
      scopeType,
      scopeTargetId,
      scopeLabel,
      targetStudents.length,
      req.auth!.profileId,
      publishedAt
    );

    const insertSnapshot = db.prepare(`
      INSERT INTO wrapped_student_snapshots (id, edition_id, student_id, snapshot_json)
      VALUES (?, ?, ?, ?)
    `);

    const semesterTitlesByStudentId = computeSemesterTitlesForCohort(
      targetStudents.map((st) => st.id)
    );

    for (const s of targetStudents) {
      const snapshot = buildWrappedSnapshotForStudent(
        s.id,
        {
          editionTitle: title,
          periodLabel,
          adminMessage,
          publishedByName,
          publishedAt,
        },
        semesterTitlesByStudentId.get(s.id)
      );
      if (!snapshot) continue;

      insertSnapshot.run(crypto.randomUUID(), editionId, s.id, JSON.stringify(snapshot));

      createNotification(
        s.profile_id,
        `Buku Wrapped Tersedia: ${title}`,
        'Ringkasan perjalanan dan pencapaian personalmu sudah terbit! Buka Dashboard untuk melihat buku Wrapped mengambangmu.',
        'wrapped'
      );
      createdCount++;
    }

    db.prepare(`UPDATE wrapped_editions SET student_count = ? WHERE id = ?`).run(
      createdCount,
      editionId
    );

    logAudit(req.auth!.profileId, 'PUBLISH_WRAPPED', 'wrapped_editions', editionId, {
      title,
      periodLabel,
      scopeType,
      scopeLabel,
      studentCount: createdCount,
    });
  });

  res.status(201).json({
    ok: true,
    editionId,
    title,
    scopeLabel,
    studentCount: createdCount,
    publishedAt,
  });
});

adminRouter.patch('/wrapped/:id/status', (req: AuthedRequest, res) => {
  const editionId = String(req.params.id ?? '').trim();
  const isActive = req.body?.is_active ? 1 : 0;

  const existing = db
    .prepare(`SELECT id, title FROM wrapped_editions WHERE id = ?`)
    .get(editionId) as { id: string; title: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Edisi Wrapped tidak ditemukan.' });
    return;
  }

  db.prepare(`UPDATE wrapped_editions SET is_active = ? WHERE id = ?`).run(isActive, editionId);
  logAudit(req.auth!.profileId, 'TOGGLE_WRAPPED_STATUS', 'wrapped_editions', editionId, {
    title: existing.title,
    isActive: Boolean(isActive),
  });

  res.json({ ok: true, is_active: Boolean(isActive) });
});

adminRouter.get('/wrapped/admin-summary', (req: AuthedRequest, res) => {
  const snapshot = buildAdminWrappedSnapshot(req.auth!.profileId);
  if (!snapshot) {
    res.status(404).json({ error: 'Profil administrator tidak ditemukan.' });
    return;
  }
  res.json({ snapshot });
});

adminRouter.get('/wrapped/:id/preview', (req, res) => {
  const editionId = String(req.params.id ?? '').trim();
  const studentId = String(req.query.studentId ?? '').trim();

  const edition = db
    .prepare(`SELECT id, title FROM wrapped_editions WHERE id = ?`)
    .get(editionId) as { id: string; title: string } | undefined;
  if (!edition) {
    res.status(404).json({ error: 'Edisi Wrapped tidak ditemukan.' });
    return;
  }

  const row = studentId
    ? (db
        .prepare(`
          SELECT ws.snapshot_json, ws.opened_at
          FROM wrapped_student_snapshots ws
          WHERE ws.edition_id = ? AND ws.student_id = ?
        `)
        .get(editionId, studentId) as { snapshot_json: string; opened_at: string | null } | undefined)
    : (db
        .prepare(`
          SELECT ws.snapshot_json, ws.opened_at
          FROM wrapped_student_snapshots ws
          JOIN students s ON s.id = ws.student_id
          WHERE ws.edition_id = ?
          ORDER BY s.total_points DESC, s.full_name ASC
          LIMIT 1
        `)
        .get(editionId) as { snapshot_json: string; opened_at: string | null } | undefined);

  if (!row) {
    res.status(404).json({ error: 'Belum ada data snapshot mahasiswa pada edisi ini.' });
    return;
  }

  const roster = db
    .prepare(`
      SELECT s.id, s.full_name, s.nim, c.name AS class_name, ws.opened_at
      FROM wrapped_student_snapshots ws
      JOIN students s ON s.id = ws.student_id
      JOIN classes c ON c.id = s.class_id
      WHERE ws.edition_id = ?
      ORDER BY s.total_points DESC, s.full_name ASC
      LIMIT 150
    `)
    .all(editionId);

  res.json({
    editionId,
    snapshot: JSON.parse(row.snapshot_json),
    openedAt: row.opened_at,
    students: roster,
  });
});

adminRouter.delete('/wrapped/:id', (req: AuthedRequest, res) => {
  const editionId = String(req.params.id ?? '').trim();
  const existing = db
    .prepare(`SELECT id, title FROM wrapped_editions WHERE id = ?`)
    .get(editionId) as { id: string; title: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Edisi Wrapped tidak ditemukan.' });
    return;
  }

  withTransaction(() => {
    db.prepare(`DELETE FROM wrapped_editions WHERE id = ?`).run(editionId);
    logAudit(req.auth!.profileId, 'DELETE_WRAPPED', 'wrapped_editions', editionId, {
      title: existing.title,
    });
  });

  res.json({ ok: true });
});

