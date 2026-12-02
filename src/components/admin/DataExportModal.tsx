import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  FileJson,
  Users,
  CalendarCheck,
  MapPin,
  ClipboardList,
  Send,
  BookOpen,
  Coins,
  Sparkles,
  Building2,
  UserCheck,
  Activity,
  RotateCcw,
  Clock,
} from 'lucide-react';
import { apiFetch, getAuthToken } from '../../lib/api.ts';
import { Button, Input, Select } from '../ui/DesignSystem.tsx';
import { Modal } from '../ui/Modal.tsx';

export type ExportDatasetKey =
  | 'students'
  | 'attendance'
  | 'offline_sessions'
  | 'assignments'
  | 'submissions'
  | 'missing_submissions'
  | 'materials'
  | 'points'
  | 'exp'
  | 'academic'
  | 'status_history'
  | 'audit_logs';

interface DataExportModalProps {
  open: boolean;
  onClose: () => void;
  programs: Array<{ id: string; name: string }>;
  classes: Array<{ id: string; name: string; study_program_id: string }>;
  initialStudyProgramId?: string;
  initialClassId?: string;
  onToast?: (type: 'success' | 'error', text: string) => void;
}

const DATASET_CATALOG: Array<{
  key: ExportDatasetKey;
  label: string;
  description: string;
  icon: any;
}> = [
  {
    key: 'students',
    label: 'Data Mahasiswa',
    description: 'NIM, nama, kelas, prodi, status, poin, EXP & tugas belum dikirim',
    icon: Users,
  },
  {
    key: 'attendance',
    label: 'Rekap Absensi',
    description: 'Kehadiran manual, impor Excel, dan absensi luring',
    icon: CalendarCheck,
  },
  {
    key: 'offline_sessions',
    label: 'Jadwal Absensi Luring',
    description: 'Sesi terjadwal, lokasi, target kelas & jumlah hadir',
    icon: MapPin,
  },
  {
    key: 'assignments',
    label: 'Daftar Tugas',
    description: 'Judul tugas, deadline, kelas target & jumlah masuk',
    icon: ClipboardList,
  },
  {
    key: 'submissions',
    label: 'Pengumpulan & Nilai Tugas',
    description: 'Jawaban mahasiswa, link Drive, file, nilai & poin',
    icon: Send,
  },
  {
    key: 'missing_submissions',
    label: 'Belum Mengumpulkan Tugas',
    description: 'Daftar mahasiswa yang belum mengirim tiap tugas per kelas',
    icon: Clock,
  },
  {
    key: 'materials',
    label: 'Materi Pembelajaran',
    description: 'Urutan modul, topik, tautan Drive & progres baca',
    icon: BookOpen,
  },
  {
    key: 'points',
    label: 'Riwayat Transaksi Poin',
    description: 'Mutasi poin akademik beserta sumber dan keterangan',
    icon: Coins,
  },
  {
    key: 'exp',
    label: 'Riwayat EXP & Streak',
    description: 'Catatan perolehan EXP harian, mingguan & pencapaian',
    icon: Sparkles,
  },
  {
    key: 'academic',
    label: 'Program Studi & Kelas',
    description: 'Daftar prodi, kelas aktif, tahun akademik & kuota',
    icon: Building2,
  },
  {
    key: 'status_history',
    label: 'Riwayat Status Mahasiswa',
    description: 'Histori perubahan status Aktif, Lulus, dan AFK',
    icon: UserCheck,
  },
  {
    key: 'audit_logs',
    label: 'Log Aktivitas Admin',
    description: 'Rekam jejak aksi administrasi pada sistem',
    icon: Activity,
  },
];

export function DataExportModal({
  open,
  onClose,
  programs,
  classes,
  initialStudyProgramId = '',
  initialClassId = '',
  onToast,
}: DataExportModalProps) {
  const [selectedKeys, setSelectedKeys] = useState<ExportDatasetKey[]>(() =>
    DATASET_CATALOG.map((d) => d.key)
  );
  const [format, setFormat] = useState<'xlsx' | 'json'>('xlsx');
  const [studyProgramId, setStudyProgramId] = useState(initialStudyProgramId);
  const [classId, setClassId] = useState(initialClassId);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loadingCounts, setLoadingCounts] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStudyProgramId(initialStudyProgramId);
    setClassId(initialClassId);
  }, [open, initialStudyProgramId, initialClassId]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingCounts(true);
    const params = new URLSearchParams();
    if (studyProgramId) params.set('studyProgramId', studyProgramId);
    if (classId) params.set('classId', classId);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    apiFetch<{ counts: Record<string, number> }>(`/api/admin/export/summary?${params.toString()}`)
      .then((res) => {
        if (!cancelled) setCounts(res.counts || {});
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCounts(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, studyProgramId, classId, dateFrom, dateTo]);

  const filteredClasses = useMemo(
    () => (studyProgramId ? classes.filter((c) => c.study_program_id === studyProgramId) : classes),
    [classes, studyProgramId]
  );

  const totalEstimatedRows = useMemo(
    () => selectedKeys.reduce((acc, k) => acc + Number(counts[k] ?? 0), 0),
    [selectedKeys, counts]
  );

  const toggleKey = (key: ExportDatasetKey) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSelectAll = () => {
    setSelectedKeys(DATASET_CATALOG.map((d) => d.key));
  };

  const handleClearAll = () => {
    setSelectedKeys([]);
  };

  const handleResetFilters = () => {
    setStudyProgramId('');
    setClassId('');
    setDateFrom('');
    setDateTo('');
  };

  const hasFilters = Boolean(studyProgramId || classId || dateFrom || dateTo);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedKeys.length === 0) {
      onToast?.('error', 'Pilih minimal satu jenis data untuk diekspor.');
      return;
    }

    setExporting(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const token = getAuthToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/admin/export', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          datasets: selectedKeys,
          format,
          studyProgramId: studyProgramId || undefined,
          classId: classId || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
        }),
      });

      if (!res.ok) {
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('application/json')) {
          const errJson = await res.json();
          throw new Error(errJson.error || 'Gagal mengekspor data.');
        }
        throw new Error(`Ekspor gagal (HTTP ${res.status}).`);
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const fallbackName = `ekspor-data-it-azril-clas.${format}`;
      const fileName = match?.[1] || fallbackName;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      onToast?.(
        'success',
        `Berhasil mengekspor ${selectedKeys.length} jenis data (${totalEstimatedRows.toLocaleString('id-ID')} baris) ke ${fileName}.`
      );
      onClose();
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal mengekspor data.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Ekspor Data Akademik"
      subtitle="Pilih kategori data yang ingin diunduh dari sistem (absensi, tugas, mahasiswa, poin, dan lainnya)."
      onClose={onClose}
      onSubmit={handleExport}
      maxWidthClass="max-w-3xl"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#4E5849] tabular-nums">
            <span className="font-bold text-[#20251D]">{selectedKeys.length}</span> kategori dipilih
            {' · '}
            <span className="font-semibold text-[#3E7B27]">
              {loadingCounts ? 'Menghitung...' : `${totalEstimatedRows.toLocaleString('id-ID')} total baris`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={exporting || selectedKeys.length === 0}>
              <Download className="w-4 h-4" />
              <span>
                {exporting
                  ? 'Menyiapkan File...'
                  : `Unduh ${format === 'xlsx' ? 'Excel (.xlsx)' : 'JSON (.json)'}`}
              </span>
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Filter Scope */}
        <div className="p-4 rounded-[20px] bg-[#F0F8DF]/65 border border-[#D5E4B6] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#20251D]">Filter Cakupan Data (Opsional)</div>
            {hasFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#3E7B27] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Filter</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 tablet:grid-cols-2 desktop:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#4E5849] mb-1">
                Program Studi
              </label>
              <Select
                value={studyProgramId}
                onChange={(e) => {
                  setStudyProgramId(e.target.value);
                  setClassId('');
                }}
                className="w-full !py-2 !text-xs"
              >
                <option value="">Semua Prodi</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#4E5849] mb-1">Kelas</label>
              <Select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full !py-2 !text-xs"
              >
                <option value="">Semua Kelas</option>
                {filteredClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#4E5849] mb-1">
                Dari Tanggal
              </label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="!py-2 !text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#4E5849] mb-1">
                Sampai Tanggal
              </label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="!py-2 !text-xs"
              />
            </div>
          </div>
        </div>

        {/* Selectable Datasets */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#20251D] tabular-nums">
              Pilih Data yang Ingin Diekspor ({selectedKeys.length}/{DATASET_CATALOG.length})
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="px-3 py-1 text-xs font-semibold rounded-full bg-[#DCECB8] text-[#20251D] hover:bg-[#B5D45D] transition-colors cursor-pointer"
              >
                Pilih Semua
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="px-3 py-1 text-xs font-semibold rounded-full bg-white border border-[#D5E4B6] text-[#4E5849] hover:text-[#D13447] hover:border-[#D13447]/40 transition-colors cursor-pointer"
              >
                Bersihkan
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 tablet:grid-cols-2 gap-2.5">
            {DATASET_CATALOG.map((item) => {
              const Icon = item.icon;
              const checked = selectedKeys.includes(item.key);
              const count = counts[item.key] ?? 0;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleKey(item.key)}
                  className={`p-3.5 rounded-[18px] border text-left transition-all flex items-start justify-between gap-3 cursor-pointer ${
                    checked
                      ? 'bg-[#F0F8DF] border-[#84B327]'
                      : 'bg-white border-[#D5E4B6] hover:border-[#B5D45D]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[#B5D45D] border-[#84B327] text-[#171A17]'
                          : 'bg-white border-[#D5E4B6] text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-[#3E7B27] shrink-0" />
                        <span className="font-display text-xs tablet:text-sm font-bold text-[#20251D] truncate">
                          {item.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6F7B68] mt-0.5 leading-snug">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-[#20251D] tabular-nums shrink-0 bg-white border border-[#D5E4B6] rounded-full px-2.5 py-0.5">
                    {loadingCounts ? '...' : count.toLocaleString('id-ID')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Output Format */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#20251D]">Format File Unduhan</div>
          <div className="grid grid-cols-1 tablet:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setFormat('xlsx')}
              className={`p-3.5 rounded-[18px] border text-left flex items-center gap-3 transition-all cursor-pointer ${
                format === 'xlsx'
                  ? 'bg-[#171A17] border-[#171A17] text-white'
                  : 'bg-white border-[#D5E4B6] text-[#20251D] hover:border-[#B5D45D]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  format === 'xlsx' ? 'bg-[#B5D45D] text-[#171A17]' : 'bg-[#DCECB8] text-[#20251D]'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs font-bold">Excel Multi-Sheet (.xlsx)</div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    format === 'xlsx' ? 'text-[#DCECB8]/80' : 'text-[#6F7B68]'
                  }`}
                >
                  Setiap data tersusun di sheet terpisah & siap diolah
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setFormat('json')}
              className={`p-3.5 rounded-[18px] border text-left flex items-center gap-3 transition-all cursor-pointer ${
                format === 'json'
                  ? 'bg-[#171A17] border-[#171A17] text-white'
                  : 'bg-white border-[#D5E4B6] text-[#20251D] hover:border-[#B5D45D]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  format === 'json' ? 'bg-[#B5D45D] text-[#171A17]' : 'bg-[#DCECB8] text-[#20251D]'
                }`}
              >
                <FileJson className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs font-bold">Backup Terstruktur (.json)</div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    format === 'json' ? 'text-[#DCECB8]/80' : 'text-[#6F7B68]'
                  }`}
                >
                  Arsip mentah lengkap untuk cadangan sistem
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
