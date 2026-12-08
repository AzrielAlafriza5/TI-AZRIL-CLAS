import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import { db } from './db.ts';
import type { AttendanceStatus, StudentStatus } from '../src/types/index.ts';

export interface AttendanceImportSheetInfo {
  name: string;
  selected: boolean;
  mode: 'weekly' | 'single' | 'unknown';
  detectedWeeks: number[];
  totalRows: number;
  note: string;
}

export interface ParsedAttendanceEntry {
  week: number;
  label: string;
  attendanceDate: string;
  raw: string;
  status: AttendanceStatus | null;
  action: 'insert' | 'update' | 'skip_duplicate' | 'empty';
  existingStatus?: AttendanceStatus | null;
  pointsDeltaPreview: number;
}

export interface ParsedAttendanceImportRow {
  rowNumber: number;
  sheetName: string;
  nim: string;
  fullName: string;
  student_id?: string;
  student_status?: StudentStatus;
  class_id?: string;
  class_name?: string;
  matchState: 'matched' | 'not_found' | 'invalid' | 'duplicate' | 'skipped';
  error?: string;
  entries: ParsedAttendanceEntry[];
  insertCount: number;
  updateCount: number;
  duplicateCount: number;
}

export interface AttendanceImportPreviewResult {
  fileName: string;
  mode: 'weekly' | 'single';
  attendanceDate: string;
  meetingNumber: number;
  dateMode: 'weekly_offset' | 'single_date';
  overwriteExisting: boolean;
  detectedWeeks: Array<{ week: number; label: string; attendanceDate: string }>;
  sheets: AttendanceImportSheetInfo[];
  rows: ParsedAttendanceImportRow[];
  summary: {
    totalStudents: number;
    matchedStudents: number;
    notFoundStudents: number;
    invalidRows: number;
    totalInsertEntries: number;
    totalUpdateEntries: number;
    totalDuplicateEntries: number;
    totalActionableEntries: number;
  };
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return new Date().toISOString().slice(0, 10);
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + days * 86400000;
  return new Date(utc).toISOString().slice(0, 10);
}

function normalizeNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeNimString(raw: string): string {
  let clean = raw.trim().replace(/\s+/g, '');
  if (/^\d+\.0+$/.test(clean)) {
    clean = clean.replace(/\.0+$/, '');
  }
  return clean;
}

export function normalizeAttendanceStatusInput(raw: string): AttendanceStatus | null {
  const v = raw.trim().toLowerCase();
  if (!v || v === '-' || v === '—' || v === '0') return null;
  if (
    [
      'h',
      'hadir',
      'd',
      'disp',
      'dispen',
      'dispensasi',
      'dispensation',
      'dispen hadir',
      'present',
      'masuk',
      '✓',
      '✔',
      'v',
      '1',
      'ok',
      'y',
      'ya',
    ].includes(v) ||
    v.startsWith('dispen')
  ) {
    return 'hadir';
  }
  if (['i', 'izin', 'ijin', 'permit', 'excused'].includes(v)) {
    return 'izin';
  }
  if (['s', 'sakit', 'sick'].includes(v)) {
    return 'sakit';
  }
  if (['a', 'alpha', 'alpa', 'absent', 'absen', 'tidak hadir', 'th', 'x'].includes(v)) {
    return 'alpha';
  }
  return null;
}

/**
 * Detects any week / meeting number >= 1 without any upper limit (e.g. Minggu ke-1 .. Minggu ke-100+).
 */
export function detectUnlimitedWeekNumber(headerText: string, parentHeaderText = ''): number | null {
  const h = headerText.trim().toLowerCase();
  if (!h) return null;

  const combined = `${parentHeaderText} ${headerText}`.trim().toLowerCase();

  // Explicit prefixes: "Minggu ke-12", "Minggu 15", "Pertemuan ke-24", "M10", "P14", "W18", "Week 20", "Sesi 11"
  const mExplicit = h.match(
    /^(?:minggu\s*(?:ke)?[-\s.:]*|pertemuan\s*(?:ke)?[-\s.:]*|week\s*[-\s.:]*|sesi\s*(?:ke)?[-\s.:]*|m\s*[-\s.:]*|p\s*[-\s.:]*|w\s*[-\s.:]*)(\d+)$/i
  );
  if (mExplicit) {
    const num = Number(mExplicit[1]);
    if (Number.isSafeInteger(num) && num >= 1) return num;
  }

  // Embedded phrase inside longer header: "Absensi Minggu ke-12 (12/12)" or "Pertemuan 16"
  const mInside = h.match(/(?:minggu|pertemuan|week|sesi)\s*(?:ke)?[-\s.:]*(\d+)/i);
  if (mInside) {
    const num = Number(mInside[1]);
    if (Number.isSafeInteger(num) && num >= 1) return num;
  }

  // Pure integer sub-header (1, 2, ..., 10, 15, 30, ...) when parent header indicates attendance/week/meeting
  if (
    /^\d+$/.test(h) &&
    /(minggu|pertemuan|absen|hadir|kehadiran|week|sesi|rekap)/.test(combined)
  ) {
    const num = Number(h);
    if (Number.isSafeInteger(num) && num >= 1) return num;
  }

  return null;
}

function extractExcelJsCellText(cell: ExcelJS.Cell | undefined): string {
  if (!cell || cell.value === null || cell.value === undefined) return '';
  const v = cell.value as any;
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return String(v);
    return String(v).trim();
  }
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) {
      return v.richText.map((part: any) => String(part?.text ?? '')).join('').trim();
    }
    if ('result' in v && v.result !== undefined && v.result !== null) {
      return String(v.result).trim();
    }
    if ('text' in v && v.text !== undefined) {
      return String(v.text).trim();
    }
  }
  return String(cell.text ?? '').trim();
}

interface RawParsedSheet {
  name: string;
  mode: 'weekly' | 'single' | 'unknown';
  weeklyCols: Array<{ week: number; col: number; label: string }>;
  note: string;
  rows: Array<{
    rowNumber: number;
    nim: string;
    fullName: string;
    singleRawStatus: string;
    weekCells: Array<{ week: number; label: string; raw: string }>;
  }>;
}

function findHeaderColumnsInRow(cells: string[]): {
  nimCol: number;
  nameCol: number;
  statusCol: number;
} {
  let nimCol = -1;
  let nameCol = -1;
  let statusCol = -1;

  for (let c = 0; c < cells.length; c++) {
    const val = cells[c].trim().toLowerCase();
    if (!val) continue;

    if (
      nimCol === -1 &&
      (val === 'nim' || val === 'n.i.m' || /\bnim\b/.test(val) || val.includes('no induk'))
    ) {
      nimCol = c;
    } else if (
      nameCol === -1 &&
      (val === 'nama' ||
        val === 'nama mahasiswa' ||
        val === 'nama lengkap' ||
        /\bnama\b/.test(val))
    ) {
      nameCol = c;
    } else if (
      statusCol === -1 &&
      ['status', 'kehadiran', 'absensi', 'keterangan hadir'].includes(val)
    ) {
      statusCol = c;
    }
  }

  return { nimCol, nameCol, statusCol };
}

export async function parseAttendanceExcelBuffer(
  buffer: Buffer,
  fileName: string,
  options: {
    attendanceDate: string;
    meetingNumber: number;
    dateMode: 'weekly_offset' | 'single_date';
    overwriteExisting: boolean;
    selectedSheets?: string[];
    getPointsForStatus: (status: AttendanceStatus) => number;
  }
): Promise<AttendanceImportPreviewResult> {
  const lowerName = fileName.toLowerCase();
  const useExcelJs = lowerName.endsWith('.xlsx');

  const rawSheets: RawParsedSheet[] = [];

  if (useExcelJs) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

    workbook.eachSheet((ws) => {
      const sheetName = ws.name;
      const totalRows = ws.rowCount || 0;
      const maxCols = Math.max(ws.columnCount || 0, ws.actualColumnCount || 0, 20);
      const maxHeaderScan = Math.min(25, totalRows);

      let headerRowIdx = -1;
      let nimCol = -1;
      let nameCol = -1;
      let statusCol = -1;

      for (let r = 1; r <= maxHeaderScan; r++) {
        const row = ws.getRow(r);
        const cells: string[] = [];
        for (let c = 1; c <= maxCols; c++) {
          cells.push(extractExcelJsCellText(row.getCell(c)));
        }
        const found = findHeaderColumnsInRow(cells);
        if (found.nimCol !== -1 || (found.nameCol !== -1 && (found.statusCol !== -1 || cells.some((v) => detectUnlimitedWeekNumber(v) !== null)))) {
          headerRowIdx = r;
          nimCol = found.nimCol === -1 ? -1 : found.nimCol + 1;
          nameCol = found.nameCol === -1 ? -1 : found.nameCol + 1;
          statusCol = found.statusCol === -1 ? -1 : found.statusCol + 1;
          break;
        }
      }

      if (headerRowIdx === -1) {
        rawSheets.push({
          name: sheetName,
          mode: 'unknown',
          weeklyCols: [],
          note: 'Header kolom NIM/Nama tidak ditemukan',
          rows: [],
        });
        return;
      }

      // Scan ALL columns (no cap on weeks!) across headerRow and optional sub-header row below/above
      const headerRow = ws.getRow(headerRowIdx);
      const prevRow = headerRowIdx > 1 ? ws.getRow(headerRowIdx - 1) : null;
      const nextRow = headerRowIdx < totalRows ? ws.getRow(headerRowIdx + 1) : null;

      const weeklyCols: Array<{ week: number; col: number; label: string }> = [];
      const seenWeeks = new Set<number>();

      for (let c = 1; c <= maxCols; c++) {
        if (c === nimCol || c === nameCol || c === statusCol) continue;
        const hText = extractExcelJsCellText(headerRow.getCell(c));
        const pText = prevRow ? extractExcelJsCellText(prevRow.getCell(c)) : '';
        const weekNum = detectUnlimitedWeekNumber(hText, pText);
        if (weekNum !== null && !seenWeeks.has(weekNum)) {
          seenWeeks.add(weekNum);
          weeklyCols.push({
            week: weekNum,
            col: c,
            label: hText || `Minggu ke-${weekNum}`,
          });
        }
      }

      // Also check if sub-headers (1, 2, 3...) are on the row immediately below headerRow
      let dataStartRow = headerRowIdx + 1;
      if (weeklyCols.length === 0 && nextRow) {
        const subWeeklyCols: Array<{ week: number; col: number; label: string }> = [];
        const subSeen = new Set<number>();
        let runningParent = '';
        for (let c = 1; c <= maxCols; c++) {
          const parentCandidate = extractExcelJsCellText(headerRow.getCell(c));
          if (parentCandidate) runningParent = parentCandidate;
          if (c === nimCol || c === nameCol || c === statusCol) continue;
          const subText = extractExcelJsCellText(nextRow.getCell(c));
          const weekNum = detectUnlimitedWeekNumber(subText, runningParent);
          if (weekNum !== null && !subSeen.has(weekNum)) {
            subSeen.add(weekNum);
            subWeeklyCols.push({
              week: weekNum,
              col: c,
              label: `Minggu ke-${weekNum}`,
            });
          }
        }
        if (subWeeklyCols.length > 0) {
          weeklyCols.push(...subWeeklyCols);
          dataStartRow = headerRowIdx + 2;
        }
      }

      weeklyCols.sort((a, b) => a.week - b.week);

      const mode: RawParsedSheet['mode'] =
        weeklyCols.length > 0 ? 'weekly' : statusCol !== -1 ? 'single' : 'unknown';

      if (mode === 'unknown') {
        rawSheets.push({
          name: sheetName,
          mode: 'unknown',
          weeklyCols: [],
          note: 'Kolom Minggu/Pertemuan atau Status tidak ditemukan',
          rows: [],
        });
        return;
      }

      const extractedRows: RawParsedSheet['rows'] = [];
      for (let r = dataStartRow; r <= totalRows; r++) {
        const row = ws.getRow(r);
        const nim = nimCol !== -1 ? normalizeNimString(extractExcelJsCellText(row.getCell(nimCol))) : '';
        const fullName =
          nameCol !== -1
            ? extractExcelJsCellText(row.getCell(nameCol)).trim().replace(/\s+/g, ' ')
            : '';

        if (!nim && !fullName) continue;
        if (
          /^(jumlah|total|keterangan|catatan|nb|mengetahui|dosen|koordinator)/i.test(nim) ||
          /^(jumlah|total|keterangan|catatan|nb|mengetahui|dosen|koordinator)/i.test(fullName)
        ) {
          continue;
        }
        if (nim.toLowerCase() === 'nim' && fullName.toLowerCase().includes('nama')) {
          continue;
        }

        const singleRawStatus =
          statusCol !== -1 ? extractExcelJsCellText(row.getCell(statusCol)) : '';
        const weekCells = weeklyCols.map((wc) => ({
          week: wc.week,
          label: wc.label,
          raw: extractExcelJsCellText(row.getCell(wc.col)),
        }));

        extractedRows.push({
          rowNumber: r,
          nim,
          fullName,
          singleRawStatus,
          weekCells,
        });
      }

      rawSheets.push({
        name: sheetName,
        mode,
        weeklyCols,
        note:
          mode === 'weekly'
            ? `${weeklyCols.length} kolom minggu/pertemuan terdeteksi`
            : 'Format 1 pertemuan (kolom Status)',
        rows: extractedRows,
      });
    });
  } else {
    const wb = XLSX.read(buffer, { type: 'buffer' });
    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const matrix = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });

      let headerRowIdx = -1;
      let nimCol = -1;
      let nameCol = -1;
      let statusCol = -1;

      for (let r = 0; r < Math.min(25, matrix.length); r++) {
        const row = (matrix[r] || []).map((v) => String(v ?? '').trim());
        const found = findHeaderColumnsInRow(row);
        if (
          found.nimCol !== -1 ||
          (found.nameCol !== -1 &&
            (found.statusCol !== -1 || row.some((v) => detectUnlimitedWeekNumber(v) !== null)))
        ) {
          headerRowIdx = r;
          nimCol = found.nimCol;
          nameCol = found.nameCol;
          statusCol = found.statusCol;
          break;
        }
      }

      if (headerRowIdx === -1) {
        rawSheets.push({
          name: sheetName,
          mode: 'unknown',
          weeklyCols: [],
          note: 'Header kolom NIM/Nama tidak ditemukan',
          rows: [],
        });
        continue;
      }

      const hRow = (matrix[headerRowIdx] || []).map((v) => String(v ?? '').trim());
      const pRow =
        headerRowIdx > 0
          ? (matrix[headerRowIdx - 1] || []).map((v) => String(v ?? '').trim())
          : [];
      const nRow =
        headerRowIdx + 1 < matrix.length
          ? (matrix[headerRowIdx + 1] || []).map((v) => String(v ?? '').trim())
          : [];

      const maxCols = Math.max(hRow.length, pRow.length, nRow.length);
      const weeklyCols: Array<{ week: number; col: number; label: string }> = [];
      const seenWeeks = new Set<number>();

      for (let c = 0; c < maxCols; c++) {
        if (c === nimCol || c === nameCol || c === statusCol) continue;
        const hText = hRow[c] ?? '';
        const pText = pRow[c] ?? '';
        const weekNum = detectUnlimitedWeekNumber(hText, pText);
        if (weekNum !== null && !seenWeeks.has(weekNum)) {
          seenWeeks.add(weekNum);
          weeklyCols.push({
            week: weekNum,
            col: c,
            label: hText || `Minggu ke-${weekNum}`,
          });
        }
      }

      let dataStartRow = headerRowIdx + 1;
      if (weeklyCols.length === 0 && nRow.length > 0) {
        let runningParent = '';
        for (let c = 0; c < maxCols; c++) {
          if (hRow[c]) runningParent = hRow[c];
          if (c === nimCol || c === nameCol || c === statusCol) continue;
          const subText = nRow[c] ?? '';
          const weekNum = detectUnlimitedWeekNumber(subText, runningParent);
          if (weekNum !== null && !seenWeeks.has(weekNum)) {
            seenWeeks.add(weekNum);
            weeklyCols.push({
              week: weekNum,
              col: c,
              label: `Minggu ke-${weekNum}`,
            });
          }
        }
        if (weeklyCols.length > 0) {
          dataStartRow = headerRowIdx + 2;
        }
      }

      weeklyCols.sort((a, b) => a.week - b.week);

      const mode: RawParsedSheet['mode'] =
        weeklyCols.length > 0 ? 'weekly' : statusCol !== -1 ? 'single' : 'unknown';

      if (mode === 'unknown') {
        rawSheets.push({
          name: sheetName,
          mode: 'unknown',
          weeklyCols: [],
          note: 'Kolom Minggu/Pertemuan atau Status tidak ditemukan',
          rows: [],
        });
        continue;
      }

      const extractedRows: RawParsedSheet['rows'] = [];
      for (let r = dataStartRow; r < matrix.length; r++) {
        const row = matrix[r] || [];
        const nim = nimCol !== -1 ? normalizeNimString(String(row[nimCol] ?? '')) : '';
        const fullName =
          nameCol !== -1
            ? String(row[nameCol] ?? '').trim().replace(/\s+/g, ' ')
            : '';

        if (!nim && !fullName) continue;
        if (
          /^(jumlah|total|keterangan|catatan|nb|mengetahui|dosen|koordinator)/i.test(nim) ||
          /^(jumlah|total|keterangan|catatan|nb|mengetahui|dosen|koordinator)/i.test(fullName)
        ) {
          continue;
        }

        const singleRawStatus = statusCol !== -1 ? String(row[statusCol] ?? '').trim() : '';
        const weekCells = weeklyCols.map((wc) => ({
          week: wc.week,
          label: wc.label,
          raw: String(row[wc.col] ?? '').trim(),
        }));

        extractedRows.push({
          rowNumber: r + 1,
          nim,
          fullName,
          singleRawStatus,
          weekCells,
        });
      }

      rawSheets.push({
        name: sheetName,
        mode,
        weeklyCols,
        note:
          mode === 'weekly'
            ? `${weeklyCols.length} kolom minggu/pertemuan terdeteksi`
            : 'Format 1 pertemuan (kolom Status)',
        rows: extractedRows,
      });
    }
  }

  // Load students from DB for fast matching by NIM and unique name fallback
  const dbStudents = db
    .prepare(`
      SELECT s.id, s.nim, s.full_name, s.status AS student_status, s.class_id, c.name AS class_name
      FROM students s
      JOIN classes c ON c.id = s.class_id
    `)
    .all() as Array<{
      id: string;
      nim: string;
      full_name: string;
      student_status: StudentStatus;
      class_id: string;
      class_name: string;
    }>;

  const studentByNim = new Map<string, (typeof dbStudents)[number]>();
  const studentsByName = new Map<string, Array<(typeof dbStudents)[number]>>();

  for (const st of dbStudents) {
    studentByNim.set(normalizeNimString(st.nim).toLowerCase(), st);
    const nKey = normalizeNameKey(st.full_name);
    const list = studentsByName.get(nKey) ?? [];
    list.push(st);
    studentsByName.set(nKey, list);
  }

  // Load existing attendance records keyed by `${student_id}:${attendance_date}:${meeting_number}`
  const existingAttRows = db
    .prepare(`SELECT student_id, attendance_date, meeting_number, status FROM attendance`)
    .all() as Array<{
      student_id: string;
      attendance_date: string;
      meeting_number: number;
      status: AttendanceStatus;
    }>;

  const existingAttMap = new Map<string, AttendanceStatus>();
  for (const er of existingAttRows) {
    existingAttMap.set(`${er.student_id}:${er.attendance_date}:${er.meeting_number}`, er.status);
  }

  const selectedSet = options.selectedSheets ? new Set(options.selectedSheets) : null;
  const hasAnyWeekly = rawSheets.some((s) => s.mode === 'weekly');
  const overallMode: 'weekly' | 'single' = hasAnyWeekly ? 'weekly' : 'single';

  const sheetsInfo: AttendanceImportSheetInfo[] = rawSheets.map((s) => ({
    name: s.name,
    selected: selectedSet ? selectedSet.has(s.name) : s.mode !== 'unknown',
    mode: s.mode,
    detectedWeeks: s.weeklyCols.map((w) => w.week),
    totalRows: s.rows.length,
    note: s.note,
  }));

  const weekLabelMap = new Map<number, string>();
  const seenStudentKeysInFile = new Set<string>();
  const parsedRows: ParsedAttendanceImportRow[] = [];

  for (const sheet of rawSheets) {
    const isSheetSelected = selectedSet ? selectedSet.has(sheet.name) : sheet.mode !== 'unknown';
    if (!isSheetSelected || sheet.mode === 'unknown') continue;

    for (const wc of sheet.weeklyCols) {
      if (!weekLabelMap.has(wc.week)) {
        weekLabelMap.set(wc.week, wc.label);
      }
    }

    for (const r of sheet.rows) {
      const nimKey = r.nim.toLowerCase();
      const nameKey = normalizeNameKey(r.fullName);

      if (!r.nim && !r.fullName) {
        parsedRows.push({
          rowNumber: r.rowNumber,
          sheetName: sheet.name,
          nim: '',
          fullName: '',
          matchState: 'invalid',
          error: 'Kolom NIM dan Nama kosong',
          entries: [],
          insertCount: 0,
          updateCount: 0,
          duplicateCount: 0,
        });
        continue;
      }

      let student = r.nim ? studentByNim.get(nimKey) : undefined;
      if (!student && r.fullName) {
        const candidates = studentsByName.get(nameKey) ?? [];
        if (candidates.length === 1) {
          student = candidates[0];
        }
      }

      if (!student) {
        parsedRows.push({
          rowNumber: r.rowNumber,
          sheetName: sheet.name,
          nim: r.nim,
          fullName: r.fullName,
          matchState: 'not_found',
          error: r.nim
            ? `NIM "${r.nim}" tidak terdaftar di database`
            : `Nama "${r.fullName}" tidak ditemukan atau duplikat di database`,
          entries: [],
          insertCount: 0,
          updateCount: 0,
          duplicateCount: 0,
        });
        continue;
      }

      if (seenStudentKeysInFile.has(student.id)) {
        parsedRows.push({
          rowNumber: r.rowNumber,
          sheetName: sheet.name,
          nim: student.nim,
          fullName: student.full_name,
          student_id: student.id,
          student_status: student.student_status,
          class_id: student.class_id,
          class_name: student.class_name,
          matchState: 'duplicate',
          error: 'Mahasiswa muncul lebih dari satu kali dalam sheet terpilih',
          entries: [],
          insertCount: 0,
          updateCount: 0,
          duplicateCount: 0,
        });
        continue;
      }
      seenStudentKeysInFile.add(student.id);

      const entries: ParsedAttendanceEntry[] = [];
      let invalidSingleStatus = false;

      if (sheet.mode === 'weekly') {
        for (const wc of r.weekCells) {
          const parsedStatus = normalizeAttendanceStatusInput(wc.raw);
          const attDate =
            options.dateMode === 'weekly_offset'
              ? addDaysToIsoDate(options.attendanceDate, (wc.week - 1) * 7)
              : options.attendanceDate;

          if (!parsedStatus) {
            entries.push({
              week: wc.week,
              label: wc.label,
              attendanceDate: attDate,
              raw: wc.raw,
              status: null,
              action: 'empty',
              pointsDeltaPreview: 0,
            });
            continue;
          }

          const existingStatus = existingAttMap.get(`${student.id}:${attDate}:${wc.week}`);
          if (existingStatus) {
            if (options.overwriteExisting && existingStatus !== parsedStatus) {
              const delta =
                options.getPointsForStatus(parsedStatus) -
                options.getPointsForStatus(existingStatus);
              entries.push({
                week: wc.week,
                label: wc.label,
                attendanceDate: attDate,
                raw: wc.raw,
                status: parsedStatus,
                action: 'update',
                existingStatus,
                pointsDeltaPreview: delta,
              });
            } else {
              entries.push({
                week: wc.week,
                label: wc.label,
                attendanceDate: attDate,
                raw: wc.raw,
                status: parsedStatus,
                action: 'skip_duplicate',
                existingStatus,
                pointsDeltaPreview: 0,
              });
            }
          } else {
            entries.push({
              week: wc.week,
              label: wc.label,
              attendanceDate: attDate,
              raw: wc.raw,
              status: parsedStatus,
              action: 'insert',
              pointsDeltaPreview: options.getPointsForStatus(parsedStatus),
            });
          }
        }
      } else {
        const parsedStatus = normalizeAttendanceStatusInput(r.singleRawStatus);
        if (!parsedStatus) {
          invalidSingleStatus = true;
        } else {
          const attDate = options.attendanceDate;
          const mNum = options.meetingNumber;
          const existingStatus = existingAttMap.get(`${student.id}:${attDate}:${mNum}`);
          if (existingStatus) {
            if (options.overwriteExisting && existingStatus !== parsedStatus) {
              const delta =
                options.getPointsForStatus(parsedStatus) -
                options.getPointsForStatus(existingStatus);
              entries.push({
                week: mNum,
                label: `Pertemuan ${mNum}`,
                attendanceDate: attDate,
                raw: r.singleRawStatus,
                status: parsedStatus,
                action: 'update',
                existingStatus,
                pointsDeltaPreview: delta,
              });
            } else {
              entries.push({
                week: mNum,
                label: `Pertemuan ${mNum}`,
                attendanceDate: attDate,
                raw: r.singleRawStatus,
                status: parsedStatus,
                action: 'skip_duplicate',
                existingStatus,
                pointsDeltaPreview: 0,
              });
            }
          } else {
            entries.push({
              week: mNum,
              label: `Pertemuan ${mNum}`,
              attendanceDate: attDate,
              raw: r.singleRawStatus,
              status: parsedStatus,
              action: 'insert',
              pointsDeltaPreview: options.getPointsForStatus(parsedStatus),
            });
          }
        }
      }

      if (invalidSingleStatus) {
        parsedRows.push({
          rowNumber: r.rowNumber,
          sheetName: sheet.name,
          nim: student.nim,
          fullName: student.full_name,
          student_id: student.id,
          student_status: student.student_status,
          class_id: student.class_id,
          class_name: student.class_name,
          matchState: 'invalid',
          error: `Status "${r.singleRawStatus || '-'}" tidak dikenali (Hadir/Izin/Sakit/Alpha)`,
          entries: [],
          insertCount: 0,
          updateCount: 0,
          duplicateCount: 0,
        });
        continue;
      }

      const insertCount = entries.filter((e) => e.action === 'insert').length;
      const updateCount = entries.filter((e) => e.action === 'update').length;
      const duplicateCount = entries.filter((e) => e.action === 'skip_duplicate').length;

      let matchState: ParsedAttendanceImportRow['matchState'] = 'matched';
      let error: string | undefined;

      if (insertCount === 0 && updateCount === 0) {
        if (duplicateCount > 0) {
          matchState = 'duplicate';
          error =
            sheet.mode === 'single'
              ? `Sudah tercatat (${entries[0].existingStatus?.toUpperCase()})`
              : 'Semua minggu pada baris ini sudah tercatat sebelumnya';
        } else {
          matchState = 'skipped';
          error = 'Tidak ada sel kehadiran yang terisi pada baris ini';
        }
      }

      parsedRows.push({
        rowNumber: r.rowNumber,
        sheetName: sheet.name,
        nim: student.nim,
        fullName: student.full_name,
        student_id: student.id,
        student_status: student.student_status,
        class_id: student.class_id,
        class_name: student.class_name,
        matchState,
        error,
        entries,
        insertCount,
        updateCount,
        duplicateCount,
      });
    }
  }

  const detectedWeeks = Array.from(weekLabelMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([week, label]) => ({
      week,
      label,
      attendanceDate:
        options.dateMode === 'weekly_offset'
          ? addDaysToIsoDate(options.attendanceDate, (week - 1) * 7)
          : options.attendanceDate,
    }));

  const totalInsertEntries = parsedRows.reduce((s, r) => s + r.insertCount, 0);
  const totalUpdateEntries = parsedRows.reduce((s, r) => s + r.updateCount, 0);
  const totalDuplicateEntries = parsedRows.reduce((s, r) => s + r.duplicateCount, 0);

  return {
    fileName,
    mode: overallMode,
    attendanceDate: options.attendanceDate,
    meetingNumber: options.meetingNumber,
    dateMode: options.dateMode,
    overwriteExisting: options.overwriteExisting,
    detectedWeeks,
    sheets: sheetsInfo,
    rows: parsedRows,
    summary: {
      totalStudents: parsedRows.length,
      matchedStudents: parsedRows.filter((r) => r.matchState === 'matched').length,
      notFoundStudents: parsedRows.filter((r) => r.matchState === 'not_found').length,
      invalidRows: parsedRows.filter((r) => r.matchState === 'invalid').length,
      totalInsertEntries,
      totalUpdateEntries,
      totalDuplicateEntries,
      totalActionableEntries: totalInsertEntries + totalUpdateEntries,
    },
  };
}
