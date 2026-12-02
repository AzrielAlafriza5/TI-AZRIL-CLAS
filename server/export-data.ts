import ExcelJS from 'exceljs';
import { db } from './db.ts';
import { getJakartaDateString, getJakartaDateTimeString } from './auth.ts';

export const EXPORT_DATASET_KEYS = [
  'students',
  'attendance',
  'offline_sessions',
  'assignments',
  'submissions',
  'missing_submissions',
  'materials',
  'points',
  'exp',
  'academic',
  'status_history',
  'audit_logs',
] as const;

export type ExportDatasetKey = (typeof EXPORT_DATASET_KEYS)[number];

export interface ExportFilters {
  studyProgramId?: string;
  classId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface ExportSummaryItem {
  key: ExportDatasetKey;
  count: number;
}

const STATUS_DISPLAY: Record<string, string> = {
  netral: 'Aktif',
  hijau: 'Lulus',
  merah: 'AFK',
};

const SUBMISSION_STATUS_DISPLAY: Record<string, string> = {
  submitted: 'Dikumpulkan',
  late: 'Terlambat',
  graded: 'Dinilai',
  revision: 'Revisi',
};

const POINT_SOURCE_DISPLAY: Record<string, string> = {
  attendance: 'Kehadiran',
  assignment: 'Tugas',
  question: 'Pertanyaan',
  critical_question: 'Pertanyaan Kritis',
  discussion: 'Diskusi',
  bonus: 'Poin Tambahan',
  adjustment: 'Penyesuaian',
};

function sanitizeExcelCell(val: unknown): string | number {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  const str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function buildStudentScopeWhere(
  alias: string,
  filters: ExportFilters,
  params: Array<string | number>
): string[] {
  const parts: string[] = [];
  if (filters.studyProgramId) {
    parts.push(`${alias}.study_program_id = ?`);
    params.push(filters.studyProgramId);
  }
  if (filters.classId) {
    parts.push(`${alias}.class_id = ?`);
    params.push(filters.classId);
  }
  return parts;
}

function addDateRangeClause(
  expr: string,
  filters: ExportFilters,
  parts: string[],
  params: Array<string | number>
): void {
  if (filters.dateFrom) {
    parts.push(`${expr} >= ?`);
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    parts.push(`${expr} <= ?`);
    params.push(filters.dateTo);
  }
}

export function normalizeExportFilters(raw: Record<string, any>): ExportFilters {
  const studyProgramId = String(raw?.studyProgramId ?? '').trim();
  const classId = String(raw?.classId ?? '').trim();
  const rawFrom = String(raw?.dateFrom ?? '').trim();
  const rawTo = String(raw?.dateTo ?? '').trim();

  return {
    studyProgramId: studyProgramId || undefined,
    classId: classId || undefined,
    dateFrom: /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) ? rawFrom : undefined,
    dateTo: /^\d{4}-\d{2}-\d{2}$/.test(rawTo) ? rawTo : undefined,
  };
}

export function getExportDatasetCounts(filters: ExportFilters): Record<ExportDatasetKey, number> {
  // 1. students
  const stuParams: Array<string | number> = [];
  const stuParts = buildStudentScopeWhere('s', filters, stuParams);
  const stuWhere = stuParts.length ? `WHERE ${stuParts.join(' AND ')}` : '';
  const studentsCount = Number(
    (db.prepare(`SELECT COUNT(*) AS c FROM students s ${stuWhere}`).get(...stuParams) as { c: number }).c
  );

  // 2. attendance
  const attParams: Array<string | number> = [];
  const attParts = buildStudentScopeWhere('s', filters, attParams);
  addDateRangeClause('a.attendance_date', filters, attParts, attParams);
  const attWhere = attParts.length ? `WHERE ${attParts.join(' AND ')}` : '';
  const attendanceCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM attendance a JOIN students s ON s.id = a.student_id ${attWhere}`
        )
        .get(...attParams) as { c: number }
    ).c
  );

  // 3. offline_sessions
  const offParams: Array<string | number> = [];
  const offParts: string[] = [];
  if (filters.classId) {
    offParts.push(
      `(oas.target_all_classes = 1 OR EXISTS (SELECT 1 FROM offline_attendance_targets oat WHERE oat.session_id = oas.id AND oat.class_id = ?))`
    );
    offParams.push(filters.classId);
  } else if (filters.studyProgramId) {
    offParts.push(
      `(oas.target_all_classes = 1 OR EXISTS (SELECT 1 FROM offline_attendance_targets oat WHERE oat.session_id = oas.id AND oat.study_program_id = ?))`
    );
    offParams.push(filters.studyProgramId);
  }
  addDateRangeClause('oas.attendance_date', filters, offParts, offParams);
  const offWhere = offParts.length ? `WHERE ${offParts.join(' AND ')}` : '';
  const offlineCount = Number(
    (
      db
        .prepare(`SELECT COUNT(*) AS c FROM offline_attendance_sessions oas ${offWhere}`)
        .get(...offParams) as { c: number }
    ).c
  );

  // 4. assignments
  const asgParams: Array<string | number> = [];
  const asgParts: string[] = [];
  if (filters.classId) {
    asgParts.push(
      `EXISTS (SELECT 1 FROM assignment_targets at WHERE at.assignment_id = a.id AND at.class_id = ?)`
    );
    asgParams.push(filters.classId);
  } else if (filters.studyProgramId) {
    asgParts.push(
      `EXISTS (SELECT 1 FROM assignment_targets at WHERE at.assignment_id = a.id AND at.study_program_id = ?)`
    );
    asgParams.push(filters.studyProgramId);
  }
  addDateRangeClause('date(a.created_at)', filters, asgParts, asgParams);
  const asgWhere = asgParts.length ? `WHERE ${asgParts.join(' AND ')}` : '';
  const assignmentsCount = Number(
    (
      db.prepare(`SELECT COUNT(*) AS c FROM assignments a ${asgWhere}`).get(...asgParams) as {
        c: number;
      }
    ).c
  );

  // 5. submissions
  const subParams: Array<string | number> = [];
  const subParts = buildStudentScopeWhere('s', filters, subParams);
  addDateRangeClause('date(sub.submitted_at)', filters, subParts, subParams);
  const subWhere = subParts.length ? `WHERE ${subParts.join(' AND ')}` : '';
  const submissionsCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM submissions sub JOIN students s ON s.id = sub.student_id ${subWhere}`
        )
        .get(...subParams) as { c: number }
    ).c
  );

  // 5b. missing_submissions
  const missParams: Array<string | number> = [];
  const missParts = buildStudentScopeWhere('s', filters, missParams);
  addDateRangeClause('date(a.created_at)', filters, missParts, missParams);
  const missWhere = missParts.length ? `AND ${missParts.join(' AND ')}` : '';
  const missingSubmissionsCount = Number(
    (
      db
        .prepare(`
          SELECT COUNT(*) AS c
          FROM students s
          JOIN assignment_targets at ON at.class_id = s.class_id
          JOIN assignments a ON a.id = at.assignment_id
          LEFT JOIN submissions sub ON sub.assignment_id = a.id AND sub.student_id = s.id
          WHERE sub.id IS NULL
          ${missWhere}
        `)
        .get(...missParams) as { c: number }
    ).c
  );

  // 6. materials
  const matParams: Array<string | number> = [];
  const matParts: string[] = [];
  if (filters.classId) {
    matParts.push(
      `EXISTS (SELECT 1 FROM material_targets mt WHERE mt.material_id = m.id AND mt.class_id = ?)`
    );
    matParams.push(filters.classId);
  } else if (filters.studyProgramId) {
    matParts.push(
      `EXISTS (SELECT 1 FROM material_targets mt WHERE mt.material_id = m.id AND mt.study_program_id = ?)`
    );
    matParams.push(filters.studyProgramId);
  }
  const matWhere = matParts.length ? `WHERE ${matParts.join(' AND ')}` : '';
  const materialsCount = Number(
    (
      db.prepare(`SELECT COUNT(*) AS c FROM materials m ${matWhere}`).get(...matParams) as {
        c: number;
      }
    ).c
  );

  // 7. points
  const ptParams: Array<string | number> = [];
  const ptParts = buildStudentScopeWhere('s', filters, ptParams);
  addDateRangeClause('date(pt.created_at)', filters, ptParts, ptParams);
  const ptWhere = ptParts.length ? `WHERE ${ptParts.join(' AND ')}` : '';
  const pointsCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM point_transactions pt JOIN students s ON s.id = pt.student_id ${ptWhere}`
        )
        .get(...ptParams) as { c: number }
    ).c
  );

  // 8. exp
  const expParams: Array<string | number> = [];
  const expParts = buildStudentScopeWhere('s', filters, expParams);
  addDateRangeClause('date(et.created_at)', filters, expParts, expParams);
  const expWhere = expParts.length ? `WHERE ${expParts.join(' AND ')}` : '';
  const expCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM exp_transactions et JOIN students s ON s.id = et.student_id ${expWhere}`
        )
        .get(...expParams) as { c: number }
    ).c
  );

  // 9. academic (programs + classes)
  const clsParams: Array<string | number> = [];
  const clsParts: string[] = [];
  if (filters.studyProgramId) {
    clsParts.push(`c.study_program_id = ?`);
    clsParams.push(filters.studyProgramId);
  }
  if (filters.classId) {
    clsParts.push(`c.id = ?`);
    clsParams.push(filters.classId);
  }
  const clsWhere = clsParts.length ? `WHERE ${clsParts.join(' AND ')}` : '';
  const classCount = Number(
    (db.prepare(`SELECT COUNT(*) AS c FROM classes c ${clsWhere}`).get(...clsParams) as { c: number })
      .c
  );
  const progCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM study_programs ${filters.studyProgramId ? 'WHERE id = ?' : ''}`
        )
        .get(...(filters.studyProgramId ? [filters.studyProgramId] : [])) as { c: number }
    ).c
  );

  // 10. status_history
  const sshParams: Array<string | number> = [];
  const sshParts = buildStudentScopeWhere('s', filters, sshParams);
  addDateRangeClause('date(ssh.created_at)', filters, sshParts, sshParams);
  const sshWhere = sshParts.length ? `WHERE ${sshParts.join(' AND ')}` : '';
  const statusHistoryCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM student_status_history ssh JOIN students s ON s.id = ssh.student_id ${sshWhere}`
        )
        .get(...sshParams) as { c: number }
    ).c
  );

  // 11. audit_logs
  const audParams: Array<string | number> = [];
  const audParts: string[] = [];
  addDateRangeClause('date(al.created_at)', filters, audParts, audParams);
  const audWhere = audParts.length ? `WHERE ${audParts.join(' AND ')}` : '';
  const auditCount = Number(
    (db.prepare(`SELECT COUNT(*) AS c FROM audit_logs al ${audWhere}`).get(...audParams) as { c: number }).c
  );

  return {
    students: studentsCount,
    attendance: attendanceCount,
    offline_sessions: offlineCount,
    assignments: assignmentsCount,
    submissions: submissionsCount,
    missing_submissions: missingSubmissionsCount,
    materials: materialsCount,
    points: pointsCount,
    exp: expCount,
    academic: progCount + classCount,
    status_history: statusHistoryCount,
    audit_logs: auditCount,
  };
}

export function queryExportDatasets(
  datasets: ExportDatasetKey[],
  filters: ExportFilters
): Record<string, Array<Record<string, unknown>>> {
  const selected = new Set(datasets);
  const result: Record<string, Array<Record<string, unknown>>> = {};

  if (selected.has('students')) {
    const params: Array<string | number> = [];
    const parts = buildStudentScopeWhere('s', filters, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          s.id AS student_id, s.class_id,
          s.nim, s.full_name, sp.code AS prodi_code, sp.name AS prodi_name,
          c.name AS class_name, c.academic_year, s.status,
          s.total_points, s.total_exp, s.current_level,
          COALESCE(ls.current_streak, 0) AS current_streak,
          COALESCE(ls.best_streak, 0) AS best_streak,
          COALESCE(ls.total_login_days, 0) AS total_login_days,
          ls.last_login_date, s.created_at
        FROM students s
        JOIN study_programs sp ON sp.id = s.study_program_id
        JOIN classes c ON c.id = s.class_id
        LEFT JOIN login_streaks ls ON ls.student_id = s.id
        ${where}
        ORDER BY sp.name ASC, c.name ASC, s.nim ASC
      `)
      .all(...params) as Array<Record<string, any>>;

    const classAssignmentsRows = db
      .prepare(`
        SELECT at.class_id, a.id AS assignment_id, a.title
        FROM assignment_targets at
        JOIN assignments a ON a.id = at.assignment_id
        ORDER BY a.created_at ASC, a.deadline ASC
      `)
      .all() as Array<{ class_id: string; assignment_id: string; title: string }>;

    const assignmentsByClass = new Map<
      string,
      Array<{ assignment_id: string; number: number; title: string }>
    >();
    for (const row of classAssignmentsRows) {
      const list = assignmentsByClass.get(row.class_id) ?? [];
      list.push({
        assignment_id: row.assignment_id,
        number: list.length + 1,
        title: row.title,
      });
      assignmentsByClass.set(row.class_id, list);
    }

    const subRows = db
      .prepare(`SELECT student_id, assignment_id FROM submissions`)
      .all() as Array<{ student_id: string; assignment_id: string }>;
    const submittedKeys = new Set<string>(
      subRows.map((sr) => `${sr.student_id}:${sr.assignment_id}`)
    );

    result.students = rows.map((r) => {
      const classTasks = assignmentsByClass.get(r.class_id) ?? [];
      const missingTasks = classTasks.filter(
        (t) => !submittedKeys.has(`${r.student_id}:${t.assignment_id}`)
      );
      const submittedCount = classTasks.length - missingTasks.length;
      const missingStatus =
        classTasks.length === 0
          ? 'Belum Ada Tugas'
          : missingTasks.length === 0
            ? 'Lengkap'
            : 'Belum Lengkap';

      return {
        NIM: r.nim,
        'Nama Lengkap': r.full_name,
        'Kode Prodi': r.prodi_code,
        'Program Studi': r.prodi_name,
        Kelas: r.class_name,
        'Tahun Akademik': r.academic_year,
        Status: STATUS_DISPLAY[r.status] ?? r.status,
        'Total Poin': Number(r.total_points ?? 0),
        'Total EXP': Number(r.total_exp ?? 0),
        Level: Number(r.current_level ?? 1),
        'Streak Saat Ini': Number(r.current_streak ?? 0),
        'Streak Terbaik': Number(r.best_streak ?? 0),
        'Total Hari Login': Number(r.total_login_days ?? 0),
        'Login Terakhir': r.last_login_date ?? '',
        'Total Tugas Kelas': classTasks.length,
        'Tugas Dikumpulkan': submittedCount,
        'Tugas Belum Dikirim': missingTasks.length,
        'Status Pengumpulan Tugas': missingStatus,
        'Daftar Tugas Belum Dikirim':
          missingTasks.length > 0
            ? missingTasks.map((t) => `Tugas ${t.number}: ${t.title}`).join('; ')
            : classTasks.length > 0
              ? 'Semua sudah dikumpulkan'
              : '-',
        'Tanggal Terdaftar': String(r.created_at ?? '').slice(0, 19).replace('T', ' '),
      };
    });
  }

  if (selected.has('attendance')) {
    const params: Array<string | number> = [];
    const parts = buildStudentScopeWhere('s', filters, params);
    addDateRangeClause('a.attendance_date', filters, parts, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          a.attendance_date, a.meeting_number, s.nim, s.full_name,
          sp.name AS prodi_name, c.name AS class_name,
          a.status, a.source, p.full_name AS recorded_by_name, a.updated_at
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        JOIN classes c ON c.id = a.class_id
        JOIN study_programs sp ON sp.id = s.study_program_id
        LEFT JOIN profiles p ON p.id = a.recorded_by
        ${where}
        ORDER BY a.attendance_date DESC, a.meeting_number DESC, c.name ASC, s.nim ASC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.attendance = rows.map((r) => ({
      Tanggal: r.attendance_date,
      'Pertemuan Ke-': Number(r.meeting_number),
      NIM: r.nim,
      'Nama Mahasiswa': r.full_name,
      'Program Studi': r.prodi_name,
      Kelas: r.class_name,
      Status: String(r.status ?? '').toUpperCase(),
      Sumber: r.source === 'luring' ? 'Absensi Luring' : String(r.source ?? '').toUpperCase(),
      'Dicatat Oleh': r.recorded_by_name ?? '',
      'Waktu Catat': String(r.updated_at ?? '').slice(0, 19).replace('T', ' '),
    }));
  }

  if (selected.has('offline_sessions')) {
    const params: Array<string | number> = [];
    const parts: string[] = [];
    if (filters.classId) {
      parts.push(
        `(oas.target_all_classes = 1 OR EXISTS (SELECT 1 FROM offline_attendance_targets oat WHERE oat.session_id = oas.id AND oat.class_id = ?))`
      );
      params.push(filters.classId);
    } else if (filters.studyProgramId) {
      parts.push(
        `(oas.target_all_classes = 1 OR EXISTS (SELECT 1 FROM offline_attendance_targets oat WHERE oat.session_id = oas.id AND oat.study_program_id = ?))`
      );
      params.push(filters.studyProgramId);
    }
    addDateRangeClause('oas.attendance_date', filters, parts, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          oas.*,
          (
            SELECT GROUP_CONCAT(c.name, ', ')
            FROM offline_attendance_targets oat
            JOIN classes c ON c.id = oat.class_id
            WHERE oat.session_id = oas.id
          ) AS target_classes,
          (
            SELECT COUNT(*) FROM attendance a
            WHERE a.attendance_date = oas.attendance_date
              AND a.meeting_number = oas.meeting_number
              AND a.status = 'hadir'
          ) AS hadir_count
        FROM offline_attendance_sessions oas
        ${where}
        ORDER BY oas.attendance_date DESC, oas.start_at DESC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.offline_sessions = rows.map((r) => ({
      'Judul Sesi': r.title,
      Tanggal: r.attendance_date,
      'Pertemuan Ke-': Number(r.meeting_number),
      'Jam Mulai (WIB)': String(r.start_at ?? '').slice(11, 16),
      'Jam Selesai (WIB)': String(r.end_at ?? '').slice(11, 16),
      Lokasi: r.location ?? '',
      'Target Kelas': r.target_all_classes ? 'Semua Kelas' : r.target_classes ?? '-',
      'Status Sesi': r.is_active ? 'Aktif' : 'Ditutup',
      'Jumlah Hadir': Number(r.hadir_count ?? 0),
      Catatan: r.notes ?? '',
    }));
  }

  if (selected.has('assignments')) {
    const params: Array<string | number> = [];
    const parts: string[] = [];
    if (filters.classId) {
      parts.push(
        `EXISTS (SELECT 1 FROM assignment_targets at WHERE at.assignment_id = a.id AND at.class_id = ?)`
      );
      params.push(filters.classId);
    } else if (filters.studyProgramId) {
      parts.push(
        `EXISTS (SELECT 1 FROM assignment_targets at WHERE at.assignment_id = a.id AND at.study_program_id = ?)`
      );
      params.push(filters.studyProgramId);
    }
    addDateRangeClause('date(a.created_at)', filters, parts, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          a.*,
          (
            SELECT GROUP_CONCAT(c.name, ', ')
            FROM assignment_targets at
            JOIN classes c ON c.id = at.class_id
            WHERE at.assignment_id = a.id
          ) AS target_classes,
          (SELECT COUNT(*) FROM submissions sub WHERE sub.assignment_id = a.id) AS submission_count,
          (SELECT COUNT(*) FROM submissions sub WHERE sub.assignment_id = a.id AND sub.status = 'graded') AS graded_count
        FROM assignments a
        ${where}
        ORDER BY a.deadline DESC, a.created_at DESC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.assignments = rows.map((r) => ({
      'Judul Tugas': r.title,
      Deskripsi: r.description ?? '',
      Instruksi: r.instructions ?? '',
      Deadline: String(r.deadline ?? '').replace('T', ' '),
      'Maks Poin': Number(r.max_points ?? 0),
      'Kelas Target': r.target_classes ?? '',
      'Lampiran Admin': r.attachment_name ?? '',
      'Total Pengumpulan': Number(r.submission_count ?? 0),
      'Sudah Dinilai': Number(r.graded_count ?? 0),
      'Tanggal Dibuat': String(r.created_at ?? '').slice(0, 19).replace('T', ' '),
    }));
  }

  if (selected.has('submissions')) {
    const params: Array<string | number> = [];
    const parts = buildStudentScopeWhere('s', filters, params);
    addDateRangeClause('date(sub.submitted_at)', filters, parts, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          a.title AS assignment_title, s.nim, s.full_name, sp.name AS prodi_name,
          c.name AS class_name, sub.status, sub.score, sub.awarded_points,
          sub.answer_text, sub.drive_link, sub.file_name, sub.admin_notes,
          sub.submitted_at, sub.graded_at
        FROM submissions sub
        JOIN assignments a ON a.id = sub.assignment_id
        JOIN students s ON s.id = sub.student_id
        JOIN classes c ON c.id = s.class_id
        JOIN study_programs sp ON sp.id = s.study_program_id
        ${where}
        ORDER BY sub.submitted_at DESC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.submissions = rows.map((r) => ({
      'Judul Tugas': r.assignment_title,
      NIM: r.nim,
      'Nama Mahasiswa': r.full_name,
      'Program Studi': r.prodi_name,
      Kelas: r.class_name,
      Status: SUBMISSION_STATUS_DISPLAY[r.status] ?? r.status,
      Nilai: r.score !== null && r.score !== undefined ? Number(r.score) : '',
      'Poin Diberikan': Number(r.awarded_points ?? 0),
      'Jawaban Teks': r.answer_text ?? '',
      'Link Drive': r.drive_link ?? '',
      'File Lampiran': r.file_name ?? '',
      'Catatan Admin': r.admin_notes ?? '',
      'Waktu Pengumpulan': String(r.submitted_at ?? '').slice(0, 19).replace('T', ' '),
      'Waktu Dinilai': r.graded_at ? String(r.graded_at).slice(0, 19).replace('T', ' ') : '',
    }));
  }

  if (selected.has('missing_submissions')) {
    const classOrderRows = db
      .prepare(`
        SELECT at.class_id, a.id AS assignment_id
        FROM assignment_targets at
        JOIN assignments a ON a.id = at.assignment_id
        ORDER BY a.created_at ASC, a.deadline ASC
      `)
      .all() as Array<{ class_id: string; assignment_id: string }>;

    const taskNumberMap = new Map<string, number>();
    const classCounter = new Map<string, number>();
    for (const row of classOrderRows) {
      const nextNum = (classCounter.get(row.class_id) ?? 0) + 1;
      classCounter.set(row.class_id, nextNum);
      taskNumberMap.set(`${row.class_id}:${row.assignment_id}`, nextNum);
    }

    const params: Array<string | number> = [];
    const parts = buildStudentScopeWhere('s', filters, params);
    addDateRangeClause('date(a.created_at)', filters, parts, params);
    const extraWhere = parts.length ? `AND ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          s.nim, s.full_name, s.status AS student_status,
          sp.name AS prodi_name, c.id AS class_id, c.name AS class_name,
          a.id AS assignment_id, a.title AS assignment_title, a.deadline
        FROM students s
        JOIN classes c ON c.id = s.class_id
        JOIN study_programs sp ON sp.id = s.study_program_id
        JOIN assignment_targets at ON at.class_id = s.class_id
        JOIN assignments a ON a.id = at.assignment_id
        LEFT JOIN submissions sub ON sub.assignment_id = a.id AND sub.student_id = s.id
        WHERE sub.id IS NULL
        ${extraWhere}
        ORDER BY sp.name ASC, c.name ASC, s.full_name ASC, a.created_at ASC, a.deadline ASC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.missing_submissions = rows.map((r) => {
      const taskNum = taskNumberMap.get(`${r.class_id}:${r.assignment_id}`) ?? 1;
      return {
        NIM: r.nim,
        'Nama Mahasiswa': r.full_name,
        'Program Studi': r.prodi_name,
        Kelas: r.class_name,
        'Status Mahasiswa': STATUS_DISPLAY[r.student_status] ?? r.student_status,
        'Tugas Ke-': `Tugas ${taskNum}`,
        'Judul Tugas': r.assignment_title,
        Deadline: String(r.deadline ?? '').replace('T', ' '),
        Keterangan: 'Belum Mengumpulkan',
      };
    });
  }

  if (selected.has('materials')) {
    const params: Array<string | number> = [];
    const parts: string[] = [];
    if (filters.classId) {
      parts.push(
        `EXISTS (SELECT 1 FROM material_targets mt WHERE mt.material_id = m.id AND mt.class_id = ?)`
      );
      params.push(filters.classId);
    } else if (filters.studyProgramId) {
      parts.push(
        `EXISTS (SELECT 1 FROM material_targets mt WHERE mt.material_id = m.id AND mt.study_program_id = ?)`
      );
      params.push(filters.studyProgramId);
    }
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          m.*,
          (
            SELECT GROUP_CONCAT(c.name, ', ')
            FROM material_targets mt
            JOIN classes c ON c.id = mt.class_id
            WHERE mt.material_id = m.id
          ) AS target_classes,
          (
            SELECT COUNT(*) FROM material_progress mp
            WHERE mp.material_id = m.id AND mp.status = 'completed'
          ) AS completed_count
        FROM materials m
        ${where}
        ORDER BY m.order_index ASC, m.published_at DESC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.materials = rows.map((r) => ({
      Urutan: Number(r.order_index ?? 1),
      'Judul Materi': r.title,
      Topik: r.topic ?? '',
      Deskripsi: r.description ?? '',
      'Link Google Drive': r.drive_url ?? '',
      'Tanggal Publikasi': r.published_at ?? '',
      'Status Publikasi': r.is_published ? 'Dipublikasikan' : 'Draft',
      'Kelas Penerima': r.target_classes ?? '',
      'Selesai Dibaca': Number(r.completed_count ?? 0),
    }));
  }

  if (selected.has('points')) {
    const params: Array<string | number> = [];
    const parts = buildStudentScopeWhere('s', filters, params);
    addDateRangeClause('date(pt.created_at)', filters, parts, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          pt.created_at, s.nim, s.full_name, sp.name AS prodi_name,
          c.name AS class_name, pt.source, pt.amount, pt.description,
          p.full_name AS admin_name
        FROM point_transactions pt
        JOIN students s ON s.id = pt.student_id
        JOIN classes c ON c.id = s.class_id
        JOIN study_programs sp ON sp.id = s.study_program_id
        LEFT JOIN profiles p ON p.id = pt.admin_id
        ${where}
        ORDER BY pt.created_at DESC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.points = rows.map((r) => ({
      Waktu: String(r.created_at ?? '').slice(0, 19).replace('T', ' '),
      NIM: r.nim,
      'Nama Mahasiswa': r.full_name,
      'Program Studi': r.prodi_name,
      Kelas: r.class_name,
      'Sumber Poin': POINT_SOURCE_DISPLAY[r.source] ?? r.source,
      'Jumlah Poin': Number(r.amount ?? 0),
      Keterangan: r.description ?? '',
      'Dicatat Oleh': r.admin_name ?? 'Sistem',
    }));
  }

  if (selected.has('exp')) {
    const params: Array<string | number> = [];
    const parts = buildStudentScopeWhere('s', filters, params);
    addDateRangeClause('date(et.created_at)', filters, parts, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          et.created_at, s.nim, s.full_name, sp.name AS prodi_name,
          c.name AS class_name, et.source, et.amount, et.description
        FROM exp_transactions et
        JOIN students s ON s.id = et.student_id
        JOIN classes c ON c.id = s.class_id
        JOIN study_programs sp ON sp.id = s.study_program_id
        ${where}
        ORDER BY et.created_at DESC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.exp = rows.map((r) => ({
      Waktu: String(r.created_at ?? '').slice(0, 19).replace('T', ' '),
      NIM: r.nim,
      'Nama Mahasiswa': r.full_name,
      'Program Studi': r.prodi_name,
      Kelas: r.class_name,
      'Sumber EXP': r.source,
      'Jumlah EXP': Number(r.amount ?? 0),
      Keterangan: r.description ?? '',
    }));
  }

  if (selected.has('academic')) {
    const progRows = db
      .prepare(`
        SELECT sp.code, sp.name, sp.description,
          (SELECT COUNT(*) FROM classes c WHERE c.study_program_id = sp.id) AS class_count,
          (SELECT COUNT(*) FROM students s WHERE s.study_program_id = sp.id) AS student_count,
          sp.created_at
        FROM study_programs sp
        ${filters.studyProgramId ? 'WHERE sp.id = ?' : ''}
        ORDER BY sp.name ASC
      `)
      .all(...(filters.studyProgramId ? [filters.studyProgramId] : [])) as Array<
      Record<string, any>
    >;

    const clsParams: Array<string | number> = [];
    const clsParts: string[] = [];
    if (filters.studyProgramId) {
      clsParts.push(`c.study_program_id = ?`);
      clsParams.push(filters.studyProgramId);
    }
    if (filters.classId) {
      clsParts.push(`c.id = ?`);
      clsParams.push(filters.classId);
    }
    const clsWhere = clsParts.length ? `WHERE ${clsParts.join(' AND ')}` : '';
    const clsRows = db
      .prepare(`
        SELECT c.name AS class_name, sp.code AS prodi_code, sp.name AS prodi_name,
          c.academic_year, c.description,
          (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count,
          c.created_at
        FROM classes c
        JOIN study_programs sp ON sp.id = c.study_program_id
        ${clsWhere}
        ORDER BY sp.name ASC, c.name ASC
      `)
      .all(...clsParams) as Array<Record<string, any>>;

    result.academic_programs = progRows.map((r) => ({
      'Kode Prodi': r.code,
      'Nama Program Studi': r.name,
      Deskripsi: r.description ?? '',
      'Jumlah Kelas': Number(r.class_count ?? 0),
      'Jumlah Mahasiswa': Number(r.student_count ?? 0),
      'Tanggal Dibuat': String(r.created_at ?? '').slice(0, 19).replace('T', ' '),
    }));

    result.academic_classes = clsRows.map((r) => ({
      'Nama Kelas': r.class_name,
      'Kode Prodi': r.prodi_code,
      'Program Studi': r.prodi_name,
      'Tahun Akademik': r.academic_year,
      Deskripsi: r.description ?? '',
      'Jumlah Mahasiswa': Number(r.student_count ?? 0),
      'Tanggal Dibuat': String(r.created_at ?? '').slice(0, 19).replace('T', ' '),
    }));
  }

  if (selected.has('status_history')) {
    const params: Array<string | number> = [];
    const parts = buildStudentScopeWhere('s', filters, params);
    addDateRangeClause('date(ssh.created_at)', filters, parts, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          ssh.created_at, s.nim, s.full_name, c.name AS class_name,
          ssh.previous_status, ssh.new_status, ssh.reason, ssh.source,
          p.full_name AS changed_by_name
        FROM student_status_history ssh
        JOIN students s ON s.id = ssh.student_id
        JOIN classes c ON c.id = s.class_id
        LEFT JOIN profiles p ON p.id = ssh.changed_by
        ${where}
        ORDER BY ssh.created_at DESC
      `)
      .all(...params) as Array<Record<string, any>>;

    result.status_history = rows.map((r) => ({
      Waktu: String(r.created_at ?? '').slice(0, 19).replace('T', ' '),
      NIM: r.nim,
      'Nama Mahasiswa': r.full_name,
      Kelas: r.class_name,
      'Status Sebelumnya': STATUS_DISPLAY[r.previous_status] ?? r.previous_status,
      'Status Baru': STATUS_DISPLAY[r.new_status] ?? r.new_status,
      Alasan: r.reason ?? '',
      Sumber: r.source,
      'Diubah Oleh': r.changed_by_name ?? 'Admin',
    }));
  }

  if (selected.has('audit_logs')) {
    const params: Array<string | number> = [];
    const parts: string[] = [];
    addDateRangeClause('date(al.created_at)', filters, parts, params);
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT al.created_at, p.full_name AS actor_name, p.role AS actor_role,
          al.action, al.target_type, al.target_id, al.details
        FROM audit_logs al
        LEFT JOIN profiles p ON p.id = al.actor_profile_id
        ${where}
        ORDER BY al.created_at DESC
        LIMIT 2000
      `)
      .all(...params) as Array<Record<string, any>>;

    result.audit_logs = rows.map((r) => ({
      Waktu: String(r.created_at ?? '').slice(0, 19).replace('T', ' '),
      Aktor: r.actor_name ?? 'Sistem',
      Peran: r.actor_role ?? '-',
      Aksi: r.action,
      'Jenis Target': r.target_type,
      'ID Target': r.target_id ?? '',
      Detail: r.details ?? '',
    }));
  }

  return result;
}

const SHEET_TITLES: Record<string, string> = {
  students: 'Data Mahasiswa',
  attendance: 'Rekap Absensi',
  offline_sessions: 'Jadwal Absensi Luring',
  assignments: 'Daftar Tugas',
  submissions: 'Pengumpulan Tugas',
  missing_submissions: 'Belum Mengumpulkan',
  materials: 'Materi Pembelajaran',
  points: 'Transaksi Poin',
  exp: 'Riwayat EXP',
  academic_programs: 'Program Studi',
  academic_classes: 'Daftar Kelas',
  status_history: 'Riwayat Status',
  audit_logs: 'Log Aktivitas',
};

function appendStyledSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  rows: Array<Record<string, unknown>>
): void {
  const safeName = sheetName.slice(0, 31).replace(/[*?:\\/[\]]/g, ' ');
  const sheet = workbook.addWorksheet(safeName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  if (rows.length === 0) {
    sheet.addRow(['Tidak ada data untuk kriteria filter ini']);
    sheet.getColumn(1).width = 42;
    return;
  }

  const headers = Object.keys(rows[0]);
  const headerRow = sheet.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFB5D45D' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF171A17' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFD5E4B6' } },
    };
  });

  rows.forEach((rowObj, idx) => {
    const values = headers.map((h) => sanitizeExcelCell(rowObj[h]));
    const dataRow = sheet.addRow(values);
    dataRow.eachCell((cell) => {
      cell.alignment = { vertical: 'middle', horizontal: typeof cell.value === 'number' ? 'right' : 'left' };
      if (idx % 2 === 1) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF7FBEF' },
        };
      }
      cell.border = {
        bottom: { style: 'hair', color: { argb: 'FFD5E4B6' } },
      };
    });
  });

  headers.forEach((h, colIdx) => {
    let maxLen = h.length;
    for (let i = 0; i < Math.min(rows.length, 200); i++) {
      const len = String(rows[i][h] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    sheet.getColumn(colIdx + 1).width = Math.min(48, Math.max(14, maxLen + 4));
  });

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: headers.length },
  };
}

export async function buildExportExcelBuffer(
  datasets: ExportDatasetKey[],
  filters: ExportFilters,
  exportedByName: string
): Promise<{ buffer: Buffer; dataMap: Record<string, Array<Record<string, unknown>>> }> {
  const dataMap = queryExportDatasets(datasets, filters);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IT AZRIL CLAS';
  workbook.created = new Date();

  const prodiLabel = filters.studyProgramId
    ? (
        db
          .prepare(`SELECT name FROM study_programs WHERE id = ?`)
          .get(filters.studyProgramId) as { name?: string } | undefined
      )?.name ?? filters.studyProgramId
    : 'Semua Program Studi';
  const classLabel = filters.classId
    ? (
        db
          .prepare(`SELECT name FROM classes WHERE id = ?`)
          .get(filters.classId) as { name?: string } | undefined
      )?.name ?? filters.classId
    : 'Semua Kelas';

  const summaryRows: Array<Record<string, unknown>> = [
    {
      Keterangan: 'Waktu Ekspor (WIB)',
      Nilai: getJakartaDateTimeString().replace('T', ' '),
    },
    {
      Keterangan: 'Diekspor Oleh',
      Nilai: exportedByName,
    },
    {
      Keterangan: 'Filter Program Studi',
      Nilai: prodiLabel,
    },
    {
      Keterangan: 'Filter Kelas',
      Nilai: classLabel,
    },
    {
      Keterangan: 'Rentang Tanggal',
      Nilai:
        filters.dateFrom || filters.dateTo
          ? `${filters.dateFrom ?? '...'} s/d ${filters.dateTo ?? '...'}`
          : 'Semua Waktu',
    },
    {
      Keterangan: '---',
      Nilai: '---',
    },
    ...Object.entries(dataMap).map(([key, rows]) => ({
      Keterangan: `Sheet: ${SHEET_TITLES[key] ?? key}`,
      Nilai: `${rows.length} baris`,
    })),
  ];

  appendStyledSheet(workbook, 'Ringkasan Ekspor', summaryRows);

  for (const [key, rows] of Object.entries(dataMap)) {
    appendStyledSheet(workbook, SHEET_TITLES[key] ?? key, rows);
  }

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return { buffer: Buffer.from(rawBuffer), dataMap };
}

export function buildExportFileBaseName(): string {
  return `ekspor-data-it-azril-clas-${getJakartaDateString()}`;
}
