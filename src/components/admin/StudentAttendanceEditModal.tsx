import { useEffect, useState } from 'react';
import { CalendarCheck, Check, Loader2 } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { Button, Select } from '../ui/DesignSystem.tsx';
import { Modal } from '../ui/Modal.tsx';
import { AttendanceStatusIndicator } from '../ui/StatusBadge.tsx';
import type { AttendanceStatus } from '../../types/index.ts';

interface AttendanceRow {
  id: string;
  student_id: string;
  attendance_date: string;
  meeting_number: number;
  status: AttendanceStatus;
  source: string;
  class_name?: string;
}

interface StudentAttendanceEditModalProps {
  open: boolean;
  studentId: string | null;
  studentName?: string;
  studentNim?: string;
  onClose: () => void;
  onSaved: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const STATUS_OPTIONS: Array<{ value: AttendanceStatus; label: string }> = [
  { value: 'hadir', label: 'Hadir / Dispen' },
  { value: 'izin', label: 'Izin' },
  { value: 'sakit', label: 'Sakit' },
  { value: 'alpha', label: 'Alpha' },
];

export function StudentAttendanceEditModal({
  open,
  studentId,
  studentName,
  studentNim,
  onClose,
  onSaved,
  onToast,
}: StudentAttendanceEditModalProps) {
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [totalPoints, setTotalPoints] = useState<number | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const loadAttendance = async (sid: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        student: { total_points: number };
        attendance: AttendanceRow[];
      }>(`/api/admin/students/${sid}`);
      const sorted = [...(res.attendance || [])].sort((a, b) => {
        if (a.meeting_number !== b.meeting_number) return a.meeting_number - b.meeting_number;
        return String(a.attendance_date).localeCompare(String(b.attendance_date));
      });
      setRows(sorted);
      setTotalPoints(Number(res.student?.total_points ?? 0));
      const drafts: Record<string, AttendanceStatus> = {};
      for (const r of sorted) drafts[r.id] = r.status;
      setDraftStatuses(drafts);
      setSavedIds([]);
    } catch (err: any) {
      onToast('error', err.message || 'Gagal memuat absensi mahasiswa.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && studentId) {
      loadAttendance(studentId);
    }
  }, [open, studentId]);

  const handleSaveRow = async (row: AttendanceRow) => {
    if (!studentId) return;
    const nextStatus = draftStatuses[row.id] ?? row.status;
    if (nextStatus === row.status) return;

    setSavingId(row.id);
    try {
      const res = await apiFetch<{
        ok: boolean;
        newStatus: AttendanceStatus;
        previousStatus: AttendanceStatus;
        pointDelta: number;
        totalPoints: number;
      }>(`/api/admin/students/${studentId}/attendance/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });

      setRows((prev) =>
        prev.map((r) => (r.id === row.id ? { ...r, status: res.newStatus } : r))
      );
      setTotalPoints(res.totalPoints);
      setSavedIds((prev) => (prev.includes(row.id) ? prev : [...prev, row.id]));

      const deltaText =
        res.pointDelta > 0
          ? ` (+${res.pointDelta} poin)`
          : res.pointDelta < 0
            ? ` (${res.pointDelta} poin)`
            : '';
      onToast(
        'success',
        `Absensi Pertemuan ${row.meeting_number} diubah: ${res.previousStatus.toUpperCase()} → ${res.newStatus.toUpperCase()}${deltaText}.`
      );
      onSaved();
    } catch (err: any) {
      onToast('error', err.message || 'Gagal memperbarui absensi.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Modal
      open={open}
      title="Ubah Absensi Mahasiswa"
      subtitle={
        studentName
          ? `${studentName}${studentNim ? ` · NIM ${studentNim}` : ''}${
              totalPoints !== null ? ` · Total Poin: ${totalPoints}` : ''
            }`
          : 'Sesuaikan status kehadiran per pertemuan'
      }
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      footer={
        <Button type="button" variant="outline" onClick={onClose}>
          Selesai
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="text-xs text-[#6F7B68] bg-[#F0F8DF]/80 border border-[#D5E4B6] rounded-2xl px-4 py-3 leading-relaxed">
          Pilih status yang benar untuk tiap pertemuan (misal <strong>Alpha → Izin</strong> atau{' '}
          <strong>Hadir / Dispen</strong>) lalu klik <strong>Simpan</strong>. Poin akademik dan
          peringkat leaderboard otomatis disesuaikan.
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#6F7B68]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat riwayat absensi...</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center space-y-2 rounded-2xl border border-dashed border-[#D5E4B6]">
            <CalendarCheck className="w-6 h-6 text-[#6F7B68] mx-auto" />
            <div className="text-sm font-semibold text-[#20251D]">Belum ada catatan absensi</div>
            <p className="text-xs text-[#6F7B68]">
              Mahasiswa ini belum memiliki data absensi dari input manual maupun impor Excel.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#D5E4B6]/80 rounded-2xl border border-[#D5E4B6] bg-white overflow-hidden">
            {rows.map((row) => {
              const draft = draftStatuses[row.id] ?? row.status;
              const isDirty = draft !== row.status;
              const isBusy = savingId === row.id;
              const wasSaved = savedIds.includes(row.id) && !isDirty;

              return (
                <div
                  key={row.id}
                  className="p-3.5 tablet:p-4 flex flex-col tablet:flex-row tablet:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#20251D] tabular-nums">
                        Minggu / Pertemuan {row.meeting_number}
                      </span>
                      <AttendanceStatusIndicator status={row.status} />
                    </div>
                    <div className="text-xs text-[#6F7B68] tabular-nums">
                      {row.attendance_date} · sumber: {row.source}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Select
                      value={draft}
                      disabled={isBusy}
                      aria-label={`Status absensi Pertemuan ${row.meeting_number}`}
                      onChange={(e) =>
                        setDraftStatuses((prev) => ({
                          ...prev,
                          [row.id]: e.target.value as AttendanceStatus,
                        }))
                      }
                      className="text-xs py-2 min-w-[140px]"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>

                    <Button
                      type="button"
                      size="sm"
                      variant={isDirty ? 'primary' : 'outline'}
                      disabled={!isDirty || isBusy}
                      onClick={() => handleSaveRow(row)}
                      className="whitespace-nowrap min-w-[82px]"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : wasSaved ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#3E7B27]" />
                          <span>Tersimpan</span>
                        </>
                      ) : (
                        <span>Simpan</span>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
