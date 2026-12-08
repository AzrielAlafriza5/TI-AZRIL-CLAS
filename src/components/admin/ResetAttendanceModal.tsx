import { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { Button, Input, Select } from '../ui/DesignSystem.tsx';
import { Modal } from '../ui/Modal.tsx';

interface ClassOption {
  id: string;
  name: string;
  study_program_name?: string;
}

interface ResetPreview {
  classId: string | null;
  scopeLabel: string;
  totalAttendanceRecords: number;
  totalStudentsWithAttendance: number;
  totalPointTransactions: number;
  totalPointsToReset: number;
}

interface ResetAttendanceModalProps {
  open: boolean;
  onClose: () => void;
  onToast?: (type: 'success' | 'error', text: string) => void;
  onResetSuccess?: () => void;
}

export function ResetAttendanceModal({
  open,
  onClose,
  onToast,
  onResetSuccess,
}: ResetAttendanceModalProps) {
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [preview, setPreview] = useState<ResetPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmText('');
    setSelectedClassId('');
    apiFetch<{ classes: ClassOption[] }>('/api/reference/academic')
      .then((res) => setClasses(res.classes || []))
      .catch(() => setClasses([]));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingPreview(true);
    const qs = selectedClassId ? `?classId=${encodeURIComponent(selectedClassId)}` : '';
    apiFetch<ResetPreview>(`/api/admin/attendance/reset-preview${qs}`)
      .then((data) => {
        if (active) setPreview(data);
      })
      .catch((err: any) => {
        if (active) onToast?.('error', err.message || 'Gagal memuat ringkasan absensi.');
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [open, selectedClassId]);

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmText.trim().toUpperCase() !== 'HAPUS') {
      onToast?.('error', 'Ketik kata HAPUS untuk mengonfirmasi penghapusan.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        scopeLabel: string;
        deletedAttendanceCount: number;
        deletedPointTransactionsCount: number;
        affectedStudentsCount: number;
      }>('/api/admin/attendance/reset', {
        method: 'POST',
        body: JSON.stringify({
          classId: selectedClassId || undefined,
          confirmText: confirmText.trim(),
        }),
      });
      onToast?.(
        'success',
        `Berhasil menghapus ${res.deletedAttendanceCount} catatan absensi (${res.scopeLabel}) dan menghitung ulang poin ${res.affectedStudentsCount} mahasiswa.`
      );
      onResetSuccess?.();
      onClose();
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal menghapus data absensi.');
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit =
    !submitting &&
    !loadingPreview &&
    confirmText.trim().toUpperCase() === 'HAPUS' &&
    ((preview?.totalAttendanceRecords ?? 0) > 0 || (preview?.totalPointTransactions ?? 0) > 0);

  return (
    <Modal
      open={open}
      title="Hapus Data Absensi Mahasiswa"
      subtitle="Bersihkan catatan absensi dan poin kehadiran terkait agar Anda dapat mengimpor ulang data absensi dari awal."
      onClose={() => {
        if (!submitting) onClose();
      }}
      onSubmit={handleConfirmReset}
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button
            type="submit"
            disabled={!canSubmit}
            className="bg-[#D13447] hover:bg-[#b82a3b] text-white border-[#D13447]"
          >
            <Trash2 className="w-4 h-4" />
            <span>{submitting ? 'Menghapus...' : 'Hapus Absensi Sekarang'}</span>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-[16px] bg-[#D13447]/10 border border-[#D13447]/30 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#D13447] shrink-0 mt-0.5" />
          <div className="text-xs text-[#20251D] space-y-1 leading-relaxed">
            <div className="font-bold text-[#D13447]">Tindakan Tidak Dapat Dibatalkan</div>
            <p className="text-[#4E5849]">
              Seluruh catatan kehadiran serta riwayat poin yang berasal dari absensi pada cakupan
              yang dipilih akan dihapus permanen, dan total poin mahasiswa akan dihitung ulang
              secara otomatis. Poin dari tugas, keaktifan, dan bonus tetap aman.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
            Cakupan Penghapusan
          </label>
          <Select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full"
            disabled={submitting}
          >
            <option value="">Semua Mahasiswa (Seluruh Kelas)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                Hanya Kelas {c.name}
                {c.study_program_name ? ` (${c.study_program_name})` : ''}
              </option>
            ))}
          </Select>
        </div>

        <div className="rounded-[16px] bg-[#F0F8DF] border border-[#D5E4B6] p-4 space-y-2 text-xs">
          <div className="font-semibold text-[#20251D]">
            Ringkasan Data yang Akan Dihapus ({preview?.scopeLabel ?? '...'}):
          </div>
          {loadingPreview ? (
            <div className="text-[#6F7B68]">Menghitung data absensi...</div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 pt-1 tabular-nums">
              <div className="rounded-xl bg-white border border-[#D5E4B6] px-3 py-2">
                <div className="text-[#6F7B68]">Catatan Absensi</div>
                <div className="font-display text-base font-bold text-[#20251D]">
                  {preview?.totalAttendanceRecords ?? 0}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-[#D5E4B6] px-3 py-2">
                <div className="text-[#6F7B68]">Mahasiswa Terdampak</div>
                <div className="font-display text-base font-bold text-[#20251D]">
                  {preview?.totalStudentsWithAttendance ?? 0}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-[#D5E4B6] px-3 py-2">
                <div className="text-[#6F7B68]">Transaksi Poin Absensi</div>
                <div className="font-display text-base font-bold text-[#20251D]">
                  {preview?.totalPointTransactions ?? 0}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-[#D5E4B6] px-3 py-2">
                <div className="text-[#6F7B68]">Poin Absensi Direset</div>
                <div className="font-display text-base font-bold text-[#D13447]">
                  {preview?.totalPointsToReset ?? 0} pts
                </div>
              </div>
            </div>
          )}
          {!loadingPreview &&
            (preview?.totalAttendanceRecords ?? 0) === 0 &&
            (preview?.totalPointTransactions ?? 0) === 0 && (
              <p className="text-[#3E7B27] font-semibold pt-1">
                Belum ada catatan absensi pada cakupan ini — Anda bisa langsung mengimpor data baru.
              </p>
            )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
            Ketik <span className="font-bold text-[#D13447]">HAPUS</span> untuk konfirmasi
          </label>
          <Input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Ketik HAPUS"
            autoComplete="off"
            disabled={submitting}
          />
        </div>
      </div>
    </Modal>
  );
}
