import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { apiFetch, getAuthToken } from '../../lib/api.ts';
import { Button, Card, Input, Select } from '../ui/DesignSystem.tsx';
import type { AttendanceStatus } from '../../types/index.ts';

interface ParsedAttendanceEntry {
  week: number;
  label: string;
  attendanceDate: string;
  raw: string;
  status: AttendanceStatus | null;
  action: 'insert' | 'update' | 'skip_duplicate' | 'empty';
  existingStatus?: AttendanceStatus | null;
  pointsDeltaPreview: number;
}

interface ParsedAttendanceRow {
  rowNumber: number;
  sheetName: string;
  nim: string;
  fullName: string;
  student_id?: string;
  class_id?: string;
  class_name?: string;
  matchState: 'matched' | 'not_found' | 'invalid' | 'duplicate' | 'skipped';
  error?: string;
  entries: ParsedAttendanceEntry[];
  insertCount: number;
  updateCount: number;
  duplicateCount: number;
}

interface SheetInfo {
  name: string;
  selected: boolean;
  mode: 'weekly' | 'single' | 'unknown';
  detectedWeeks: number[];
  totalRows: number;
  note: string;
}

interface PreviewData {
  fileName: string;
  mode: 'weekly' | 'single';
  attendanceDate: string;
  meetingNumber: number;
  dateMode: 'weekly_offset' | 'single_date';
  overwriteExisting: boolean;
  detectedWeeks: Array<{ week: number; label: string; attendanceDate: string }>;
  sheets: SheetInfo[];
  rows: ParsedAttendanceRow[];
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

interface CommitSummary {
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  affectedStudents: number;
  weeksCount: number;
  totalCommitted: number;
}

interface AttendanceExcelImportPanelProps {
  onToast?: (type: 'success' | 'error', text: string) => void;
  onImportComplete?: () => void;
  onRequestReset?: () => void;
  resetNonce?: number;
}

function getJakartaTodayDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const SHORT_STATUS: Record<AttendanceStatus, string> = {
  hadir: 'H',
  izin: 'I',
  sakit: 'S',
  alpha: 'A',
};

export function AttendanceExcelImportPanel({
  onToast,
  onImportComplete,
  onRequestReset,
  resetNonce = 0,
}: AttendanceExcelImportPanelProps) {
  const [file, setFile] = useState<File | null>(null);
  const [attendanceDate, setAttendanceDate] = useState(getJakartaTodayDate);
  const [meetingNumber, setMeetingNumber] = useState(1);
  const [dateMode, setDateMode] = useState<'weekly_offset' | 'single_date'>('weekly_offset');
  const [overwriteExisting, setOverwriteExisting] = useState(false);

  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [rowFilter, setRowFilter] = useState<'all' | 'matched' | 'duplicate' | 'problem'>('all');
  const [commitResult, setCommitResult] = useState<CommitSummary | null>(null);

  useEffect(() => {
    if (resetNonce > 0) {
      setPreview(null);
      setCommitResult(null);
      setRowFilter('all');
    }
  }, [resetNonce]);

  const downloadTemplate = (kind: 'multi' | 'single') => {
    const wb = XLSX.utils.book_new();
    if (kind === 'multi') {
      const sampleWeeks1: Record<string, string> = {
        NIM: '230101001',
        Nama: 'Azril Al Afriza',
      };
      const sampleWeeks2: Record<string, string> = {
        NIM: '230101002',
        Nama: 'Nadia Putri Maharani',
      };
      for (let w = 1; w <= 16; w++) {
        sampleWeeks1[`Minggu ke-${w}`] = w === 4 ? 'I' : 'H';
        sampleWeeks2[`Minggu ke-${w}`] = w === 7 ? 'S' : 'H';
      }
      const ws = XLSX.utils.json_to_sheet([sampleWeeks1, sampleWeeks2]);
      XLSX.utils.book_append_sheet(wb, ws, 'Absensi Mingguan');
      XLSX.writeFile(wb, 'template_absensi_multi_minggu.xlsx');
    } else {
      const rows = [
        { NIM: '230101001', Nama: 'Azril Al Afriza', Status: 'Hadir' },
        { NIM: '230101002', Nama: 'Nadia Putri Maharani', Status: 'Izin' },
      ];
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'Absensi Pertemuan');
      XLSX.writeFile(wb, 'template_absensi_it_azril_clas.xlsx');
    }
  };

  const runPreview = async (
    targetFile: File,
    overrides?: {
      selectedSheets?: string[];
      overwrite?: boolean;
      dMode?: 'weekly_offset' | 'single_date';
    }
  ) => {
    setParsing(true);
    setCommitResult(null);
    try {
      const form = new FormData();
      form.append('file', targetFile);
      form.append('attendanceDate', attendanceDate);
      form.append('meetingNumber', String(Math.max(1, meetingNumber)));
      form.append('dateMode', overrides?.dMode ?? dateMode);
      form.append('overwriteExisting', (overrides?.overwrite ?? overwriteExisting) ? '1' : '0');
      if (overrides?.selectedSheets) {
        form.append('selectedSheets', JSON.stringify(overrides.selectedSheets));
      }

      const token = getAuthToken();
      const res = await fetch('/api/admin/import/attendance/flexible-preview', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memproses file Excel absensi.');

      setPreview(data);
      setRowFilter('all');
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal membaca file absensi.');
    } finally {
      setParsing(false);
    }
  };

  const handlePreviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      onToast?.('error', 'Pilih file Excel atau CSV absensi terlebih dahulu.');
      return;
    }
    await runPreview(file);
  };

  const handleToggleSheet = async (sheetName: string) => {
    if (!file || !preview) return;
    const current = preview.sheets.filter((s) => s.selected).map((s) => s.name);
    const next = current.includes(sheetName)
      ? current.filter((n) => n !== sheetName)
      : [...current, sheetName];
    await runPreview(file, { selectedSheets: next });
  };

  const handleCommit = async () => {
    if (!preview) return;
    setCommitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; summary: CommitSummary }>(
        '/api/admin/import/attendance/flexible-commit',
        {
          method: 'POST',
          body: JSON.stringify({
            fileName: preview.fileName,
            attendanceDate: preview.attendanceDate,
            meetingNumber: preview.meetingNumber,
            dateMode: preview.dateMode,
            overwriteExisting: preview.overwriteExisting,
            rows: preview.rows,
          }),
        }
      );
      setCommitResult(res.summary);
      setPreview(null);
      setFile(null);
      onToast?.(
        'success',
        `Impor selesai: ${res.summary.totalCommitted} catatan absensi (${res.summary.weeksCount} minggu/pertemuan) berhasil disimpan.`
      );
      onImportComplete?.();
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal menyimpan data impor absensi.');
    } finally {
      setCommitting(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setPreview(null);
    setCommitResult(null);
    setRowFilter('all');
  };

  const filteredRows = useMemo(() => {
    if (!preview) return [];
    return preview.rows.filter((r) => {
      if (rowFilter === 'all') return true;
      if (rowFilter === 'matched') return r.matchState === 'matched';
      if (rowFilter === 'duplicate') return r.matchState === 'duplicate';
      return r.matchState === 'not_found' || r.matchState === 'invalid';
    });
  }, [preview, rowFilter]);

  const showSheetColumn = (preview?.sheets.filter((s) => s.selected).length ?? 0) > 1;

  const renderEntryCell = (entry: ParsedAttendanceEntry | undefined) => {
    if (!entry || entry.action === 'empty' || !entry.status) {
      return <span className="text-xs text-[#6F7B68]">—</span>;
    }

    const code = SHORT_STATUS[entry.status];

    if (entry.action === 'skip_duplicate') {
      return (
        <span
          title={`Sudah tercatat (${entry.existingStatus?.toUpperCase()}) pada ${entry.attendanceDate}`}
          className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F0F8DF] border border-[#D5E4B6] text-[#6F7B68] text-xs font-semibold tabular-nums"
        >
          {code} · Ada
        </span>
      );
    }

    if (entry.action === 'update') {
      return (
        <span
          title={`Akan diperbarui: ${entry.existingStatus?.toUpperCase()} → ${entry.status.toUpperCase()} (${entry.attendanceDate})`}
          className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#9A6005] text-xs font-bold tabular-nums"
        >
          {code} (Ubah)
        </span>
      );
    }

    const cls =
      entry.status === 'hadir'
        ? 'bg-[#DCECB8] text-[#2D6818]'
        : entry.status === 'alpha'
          ? 'bg-[#D13447]/10 text-[#D13447]'
          : 'bg-[#C27C0A]/15 text-[#9A6005]';

    return (
      <span
        title={`${entry.status.toUpperCase()} · ${entry.attendanceDate}`}
        className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold tabular-nums ${cls}`}
      >
        {code}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {commitResult && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#DCECB8] text-[#2D6818] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#20251D]">
                  Impor Absensi Berhasil Disimpan
                </h3>
                <p className="text-xs text-[#4E5849] mt-1 tabular-nums">
                  {commitResult.totalCommitted} catatan disimpan ({commitResult.insertedCount} baru
                  {' · '}
                  {commitResult.updatedCount} diperbarui{' · '}
                  {commitResult.skippedCount} dilewati) untuk {commitResult.affectedStudents} mahasiswa
                  di {commitResult.weeksCount} minggu/pertemuan.
                </p>
              </div>
            </div>
            <Button type="button" onClick={handleReset}>
              <RefreshCw className="w-4 h-4" />
              <span>Impor File Lain</span>
            </Button>
          </div>
        </Card>
      )}

      {!preview && !commitResult && (
        <Card>
          <form onSubmit={handlePreviewSubmit} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#DCECB8] text-[#20251D] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-[#20251D]">
                    Impor Absensi Excel (Tanpa Batasan Minggu)
                  </h2>
                  <p className="text-xs text-[#6F7B68]">
                    Mendukung kolom Minggu ke-1 s/d Minggu ke-N berapapun jumlahnya (10, 16, 24,
                    50+ minggu) maupun format 1 pertemuan.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onRequestReset && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRequestReset}
                    className="text-[#D13447] border-[#D13447]/40 hover:bg-[#D13447]/10 hover:text-[#D13447]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Absensi Lama</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadTemplate('multi')}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template Multi-Minggu</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadTemplate('single')}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template 1 Pertemuan</span>
                </Button>
              </div>
            </div>

            <div className="rounded-[18px] bg-[#F0F8DF]/75 border border-[#D5E4B6] p-4 text-xs text-[#4E5849] space-y-1.5 leading-relaxed">
              <div>
                <strong className="text-[#20251D]">Format yang dikenali otomatis:</strong>
              </div>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <strong className="text-[#20251D]">Multi-Minggu / Pertemuan:</strong> Kolom{' '}
                  <strong className="text-[#20251D]">NIM</strong> /{' '}
                  <strong className="text-[#20251D]">Nama</strong> diikuti kolom{' '}
                  <strong className="text-[#20251D]">Minggu ke-1, Minggu ke-2, ..., Minggu ke-N</strong>{' '}
                  (atau Pertemuan 1..N, M1..MN, W1..WN) tanpa batas maksimal minggu.
                </li>
                <li>
                  <strong className="text-[#20251D]">Nilai Kehadiran:</strong>{' '}
                  <span className="font-semibold text-[#20251D]">H / Hadir / Dispen / D / 1 / ✓</span>{' '}
                  (terhitung Hadir),{' '}
                  <span className="font-semibold text-[#20251D]">I / Izin</span> (Izin),{' '}
                  <span className="font-semibold text-[#20251D]">S / Sakit</span> (Sakit),{' '}
                  <span className="font-semibold text-[#20251D]">A / Alpha / X</span> (Alpha). Sel
                  kosong atau <span className="font-semibold">-</span> dilewati otomatis.
                </li>
              </ul>
            </div>

            <div className="grid grid-cols-1 tablet:grid-cols-2 desktop:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                  Tanggal Mulai (Minggu ke-1)
                </label>
                <Input
                  type="date"
                  required
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                  Penanggalan Multi-Minggu
                </label>
                <Select
                  value={dateMode}
                  onChange={(e) =>
                    setDateMode(e.target.value === 'single_date' ? 'single_date' : 'weekly_offset')
                  }
                  className="w-full"
                >
                  <option value="weekly_offset">Otomatis +7 hari per minggu</option>
                  <option value="single_date">Gunakan tanggal di atas untuk semua</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                  Pertemuan Ke- (Format 1 Kolom)
                </label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={meetingNumber}
                  onChange={(e) => setMeetingNumber(Math.max(1, Number(e.target.value) || 1))}
                  className="tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                  File (.xlsx / .xls / .csv)
                </label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-[#4E5849] file:mr-2.5 file:py-2 file:px-3.5 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#DCECB8] file:text-[#20251D] hover:file:bg-[#B5D45D] cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#20251D] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                  className="accent-[#171A17] w-4 h-4 rounded cursor-pointer"
                />
                <span>Perbarui status absensi jika mahasiswa sudah tercatat sebelumnya</span>
              </label>

              <Button type="submit" disabled={parsing || !file}>
                <Upload className="w-4 h-4" />
                <span>{parsing ? 'Memindai File...' : 'Baca & Tampilkan Preview'}</span>
              </Button>
            </div>
          </form>
        </Card>
      )}

      {preview && (
        <Card className="p-0 overflow-hidden">
          <div className="p-5 tablet:p-6 border-b border-[#D5E4B6] space-y-4">
            <div className="flex flex-col desktop:flex-row desktop:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#20251D]">
                  Preview Impor Absensi: {preview.fileName}
                </h3>
                <p className="text-xs text-[#6F7B68] mt-1 tabular-nums">
                  {preview.mode === 'weekly'
                    ? `${preview.detectedWeeks.length} minggu terdeteksi (Minggu ke-${preview.detectedWeeks[0]?.week ?? 1} s/d ke-${preview.detectedWeeks[preview.detectedWeeks.length - 1]?.week ?? 1})`
                    : `Pertemuan ke-${preview.meetingNumber} (${preview.attendanceDate})`}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="text-[#3E7B27] font-semibold">
                    {preview.summary.totalInsertEntries} baru
                  </span>
                  {preview.summary.totalUpdateEntries > 0 && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="text-[#9A6005] font-semibold">
                        {preview.summary.totalUpdateEntries} pembaruan
                      </span>
                    </>
                  )}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{preview.summary.totalDuplicateEntries} sudah ada</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className={preview.summary.notFoundStudents + preview.summary.invalidRows > 0 ? 'text-[#D13447] font-semibold' : ''}>
                    {preview.summary.notFoundStudents + preview.summary.invalidRows} bermasalah
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button type="button" variant="outline" size="sm" onClick={handleReset}>
                  Unggah Ulang
                </Button>
                <Button
                  type="button"
                  disabled={committing || preview.summary.totalActionableEntries === 0}
                  onClick={handleCommit}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {committing
                      ? 'Menyimpan...'
                      : `Konfirmasi & Simpan (${preview.summary.totalActionableEntries} Catatan)`}
                  </span>
                </Button>
              </div>
            </div>

            {/* Multi-sheet selector */}
            {preview.sheets.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-[#4E5849]">Sheet Excel:</span>
                {preview.sheets.map((sh) => (
                  <button
                    key={sh.name}
                    type="button"
                    disabled={sh.mode === 'unknown' || parsing}
                    onClick={() => handleToggleSheet(sh.name)}
                    title={sh.note}
                    className={`font-display px-3 py-1 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      sh.selected
                        ? 'bg-[#171A17] text-[#B5D45D] border-[#171A17]'
                        : 'bg-white text-[#4E5849] border-[#D5E4B6] hover:border-[#B5D45D]'
                    }`}
                  >
                    {sh.name} ({sh.totalRows})
                  </button>
                ))}
              </div>
            )}

            {/* Row Filter Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `Semua (${preview.rows.length})` },
                  { id: 'matched', label: `Siap Diimpor (${preview.summary.matchedStudents})` },
                  {
                    id: 'duplicate',
                    label: `Sudah Ada (${preview.rows.filter((r) => r.matchState === 'duplicate').length})`,
                  },
                  {
                    id: 'problem',
                    label: `Bermasalah (${preview.summary.notFoundStudents + preview.summary.invalidRows})`,
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRowFilter(opt.id as any)}
                    className={`font-display px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      rowFilter === opt.id
                        ? 'bg-[#B5D45D] text-[#171A17]'
                        : 'bg-[#F0F8DF] text-[#4E5849] border border-[#D5E4B6] hover:border-[#B5D45D]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#20251D] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  disabled={parsing}
                  onChange={(e) => {
                    const nextVal = e.target.checked;
                    setOverwriteExisting(nextVal);
                    if (file) {
                      const activeSheets = preview.sheets
                        .filter((s) => s.selected)
                        .map((s) => s.name);
                      runPreview(file, {
                        selectedSheets: activeSheets,
                        overwrite: nextVal,
                      });
                    }
                  }}
                  className="accent-[#171A17] w-3.5 h-3.5 rounded cursor-pointer"
                />
                <span>Perbarui jika sudah ada</span>
              </label>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#D5E4B6] bg-[#F0F8DF]/80 text-xs font-semibold text-[#4E5849]">
                  <th className="py-3 px-4 w-14 text-center">Baris</th>
                  {showSheetColumn && <th className="py-3 px-4 whitespace-nowrap">Sheet</th>}
                  <th className="py-3 px-4 whitespace-nowrap">NIM</th>
                  <th className="py-3 px-4 min-w-[180px] whitespace-nowrap">Nama Mahasiswa</th>
                  <th className="py-3 px-4 whitespace-nowrap">Kelas</th>
                  {preview.mode === 'weekly' ? (
                    preview.detectedWeeks.map((wk) => (
                      <th
                        key={wk.week}
                        title={`Tanggal target: ${wk.attendanceDate}`}
                        className="py-2.5 px-3 whitespace-nowrap text-center"
                      >
                        <div className="font-display font-bold text-[#20251D]">M{wk.week}</div>
                        <div className="text-[10px] font-normal text-[#6F7B68] tabular-nums">
                          {wk.attendanceDate.slice(5)}
                        </div>
                      </th>
                    ))
                  ) : (
                    <th className="py-3 px-4 whitespace-nowrap text-center">
                      Pertemuan {preview.meetingNumber}
                    </th>
                  )}
                  <th className="py-3 px-4 min-w-[180px]">Hasil Validasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5E4B6]/70">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={
                        5 +
                        (showSheetColumn ? 1 : 0) +
                        (preview.mode === 'weekly' ? preview.detectedWeeks.length : 1)
                      }
                      className="py-10 text-center text-sm text-[#6F7B68]"
                    >
                      Tidak ada baris yang cocok dengan filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((r, idx) => {
                    const entryByWeek = new Map<number, ParsedAttendanceEntry>(
                      r.entries.map((e) => [e.week, e])
                    );

                    return (
                      <tr key={`${r.sheetName}-${r.rowNumber}-${idx}`} className="hover:bg-[#F0F8DF]/45">
                        <td className="py-3 px-4 text-center text-xs text-[#6F7B68] tabular-nums">
                          {r.rowNumber}
                        </td>
                        {showSheetColumn && (
                          <td className="py-3 px-4 text-xs text-[#6F7B68] whitespace-nowrap">
                            {r.sheetName}
                          </td>
                        )}
                        <td className="py-3 px-4 text-xs font-semibold text-[#20251D] tabular-nums whitespace-nowrap">
                          {r.nim || '—'}
                        </td>
                        <td className="py-3 px-4 font-display font-bold text-[#20251D] whitespace-nowrap">
                          {r.fullName || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#6F7B68] whitespace-nowrap">
                          {r.class_name || '—'}
                        </td>
                        {preview.mode === 'weekly' ? (
                          preview.detectedWeeks.map((wk) => (
                            <td key={wk.week} className="py-3 px-3 text-center whitespace-nowrap">
                              {renderEntryCell(entryByWeek.get(wk.week))}
                            </td>
                          ))
                        ) : (
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {renderEntryCell(r.entries[0])}
                          </td>
                        )}
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          {r.matchState === 'matched' ? (
                            <span className="inline-flex items-center gap-1 text-[#3E7B27] font-semibold tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {r.insertCount > 0 && `${r.insertCount} baru`}
                                {r.insertCount > 0 && r.updateCount > 0 && ' · '}
                                {r.updateCount > 0 && `${r.updateCount} ubah`}
                              </span>
                            </span>
                          ) : r.matchState === 'duplicate' || r.matchState === 'skipped' ? (
                            <span className="text-[#6F7B68] font-medium">{r.error}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#D13447] font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{r.error}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
