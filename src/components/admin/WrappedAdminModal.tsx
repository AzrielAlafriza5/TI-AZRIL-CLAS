import { useEffect, useState } from 'react';
import { BookOpen, Eye, EyeOff, Send, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { Button, Input, Select, Textarea } from '../ui/DesignSystem.tsx';
import { Modal, ConfirmDialog } from '../ui/Modal.tsx';
import type { WrappedEditionSummary, WrappedSnapshotData } from '../../types/index.ts';

interface WrappedAdminModalProps {
  open: boolean;
  onClose: () => void;
  programs: Array<{ id: string; name: string }>;
  classes: Array<{ id: string; name: string; study_program_id: string }>;
  onToast?: (type: 'success' | 'error', text: string) => void;
  onPreviewSnapshot: (snapshot: WrappedSnapshotData) => void;
  onOpenAdminWrapped?: () => void;
}

export function WrappedAdminModal({
  open,
  onClose,
  programs,
  classes,
  onToast,
  onPreviewSnapshot,
  onOpenAdminWrapped,
}: WrappedAdminModalProps) {
  const [editions, setEditions] = useState<WrappedEditionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [title, setTitle] = useState(`Wrapped IT AZRIL CLAS ${new Date().getFullYear()}`);
  const [periodLabel, setPeriodLabel] = useState('Kilas Balik Semester Aktif');
  const [adminMessage, setAdminMessage] = useState('');
  const [scopeType, setScopeType] = useState<'all' | 'study_program' | 'class'>('all');
  const [scopeTargetId, setScopeTargetId] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<WrappedEditionSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadEditions = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ editions: WrappedEditionSummary[] }>('/api/admin/wrapped');
      setEditions(res.editions || []);
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal memuat riwayat Wrapped.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadEditions();
    }
  }, [open]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onToast?.('error', 'Judul Wrapped wajib diisi.');
      return;
    }
    if (scopeType !== 'all' && !scopeTargetId) {
      onToast?.(
        'error',
        scopeType === 'study_program'
          ? 'Pilih Program Studi target terlebih dahulu.'
          : 'Pilih Kelas target terlebih dahulu.'
      );
      return;
    }

    setPublishing(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        editionId: string;
        title: string;
        studentCount: number;
        scopeLabel: string;
      }>('/api/admin/wrapped/publish', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          periodLabel: periodLabel.trim(),
          adminMessage: adminMessage.trim(),
          scopeType,
          scopeTargetId: scopeType === 'all' ? null : scopeTargetId,
        }),
      });
      onToast?.(
        'success',
        `Wrapped "${res.title}" diterbitkan untuk ${res.studentCount} mahasiswa (${res.scopeLabel}). Notifikasi sudah dikirim!`
      );
      setAdminMessage('');
      await loadEditions();
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal menerbitkan Wrapped.');
    } finally {
      setPublishing(false);
    }
  };

  const handleToggleActive = async (ed: WrappedEditionSummary) => {
    try {
      await apiFetch(`/api/admin/wrapped/${ed.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !ed.is_active }),
      });
      onToast?.(
        'success',
        ed.is_active
          ? `Wrapped "${ed.title}" disembunyikan dari dashboard mahasiswa.`
          : `Wrapped "${ed.title}" ditampilkan kembali di dashboard mahasiswa.`
      );
      await loadEditions();
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal mengubah status publikasi.');
    }
  };

  const handlePreview = async (ed: WrappedEditionSummary) => {
    try {
      const res = await apiFetch<{ snapshot: WrappedSnapshotData }>(
        `/api/admin/wrapped/${ed.id}/preview`
      );
      onPreviewSnapshot(res.snapshot);
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal membuka pratinjau Wrapped.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/wrapped/${deleteTarget.id}`, { method: 'DELETE' });
      onToast?.('success', `Edisi "${deleteTarget.title}" berhasil dihapus.`);
      setDeleteTarget(null);
      await loadEditions();
    } catch (err: any) {
      onToast?.('error', err.message || 'Gagal menghapus edisi Wrapped.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        title="Wrapped & Ringkasan Personal Mahasiswa"
        subtitle="Terbitkan buku ringkasan pencapaian personal untuk setiap mahasiswa. Begitu diterbitkan, mahasiswa menerima notifikasi dan melihat buku Wrapped mengambang di dashboard mereka."
        onClose={onClose}
        maxWidthClass="max-w-3xl"
        footer={
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            {onOpenAdminWrapped ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  onClose();
                  onOpenAdminWrapped();
                }}
              >
                <BookOpen className="w-4 h-4" />
                <span>Buka Wrapped Saya (Admin)</span>
              </Button>
            ) : (
              <span />
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              Tutup
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          {/* Publish Form */}
          <form
            onSubmit={handlePublish}
            className="rounded-[20px] bg-[#F0F8DF]/80 border border-[#D5E4B6] p-4 tablet:p-5 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#171A17] text-[#B5D45D] flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-[#20251D]">
                  Terbitkan Edisi Wrapped Baru
                </h3>
                <p className="text-xs text-[#6F7B68]">
                  Statistik kehadiran, tugas, poin, peringkat, XP, streak, dan apresiasi dihitung
                  otomatis per mahasiswa dari data asli.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 tablet:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                  Judul Edisi Wrapped
                </label>
                <Input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Wrapped Semester Ganjil 2026"
                  maxLength={120}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                  Label Periode
                </label>
                <Input
                  type="text"
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  placeholder="Contoh: Semester Ganjil · 2026"
                  maxLength={80}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 tablet:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                  Target Penerima
                </label>
                <Select
                  value={scopeType}
                  onChange={(e) => {
                    const next = e.target.value as 'all' | 'study_program' | 'class';
                    setScopeType(next);
                    if (next === 'study_program') setScopeTargetId(programs[0]?.id ?? '');
                    else if (next === 'class') setScopeTargetId(classes[0]?.id ?? '');
                    else setScopeTargetId('');
                  }}
                  className="w-full"
                >
                  <option value="all">Semua Mahasiswa (Seluruh Kelas)</option>
                  <option value="study_program">Berdasarkan Program Studi</option>
                  <option value="class">Berdasarkan Kelas Tertentu</option>
                </Select>
              </div>

              {scopeType === 'study_program' && (
                <div>
                  <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                    Pilih Program Studi
                  </label>
                  <Select
                    value={scopeTargetId}
                    onChange={(e) => setScopeTargetId(e.target.value)}
                    className="w-full"
                  >
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {scopeType === 'class' && (
                <div>
                  <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                    Pilih Kelas
                  </label>
                  <Select
                    value={scopeTargetId}
                    onChange={(e) => setScopeTargetId(e.target.value)}
                    className="w-full"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Pesan Penutup Khusus dari Pengajar / Admin (Opsional)
              </label>
              <Textarea
                rows={3}
                value={adminMessage}
                onChange={(e) => setAdminMessage(e.target.value)}
                placeholder="Kosongkan untuk memakai pesan apresiasi hangat default, atau tulis pesan khusus yang tampil di lembar terakhir setiap mahasiswa..."
                maxLength={600}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={publishing}>
                <Send className="w-4 h-4" />
                <span>{publishing ? 'Menerbitkan...' : 'Terbitkan Wrapped & Kirim Notifikasi'}</span>
              </Button>
            </div>
          </form>

          {/* Published Editions List */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#20251D]">
              Riwayat Edisi Wrapped ({editions.length})
            </h3>

            {loading ? (
              <div className="py-6 text-center text-xs text-[#6F7B68]">Memuat edisi Wrapped...</div>
            ) : editions.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#6F7B68] rounded-[18px] border border-dashed border-[#D5E4B6]">
                Belum ada Wrapped yang diterbitkan. Klik tombol di atas untuk menerbitkan edisi
                pertama.
              </div>
            ) : (
              <div className="divide-y divide-[#D5E4B6] rounded-[18px] border border-[#D5E4B6] bg-white overflow-hidden">
                {editions.map((ed) => (
                  <div
                    key={ed.id}
                    className="p-4 flex flex-col tablet:flex-row tablet:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-[#20251D]">
                          {ed.title}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            ed.is_active ? 'text-[#3E7B27]' : 'text-[#6F7B68]'
                          }`}
                        >
                          · {ed.is_active ? 'Aktif di Dashboard' : 'Disembunyikan'}
                        </span>
                      </div>
                      <div className="text-xs text-[#6F7B68] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" /> {ed.student_count} mahasiswa
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{ed.opened_count} sudah membuka</span>
                        <span aria-hidden="true">·</span>
                        <span>{ed.scope_label}</span>
                        <span aria-hidden="true">·</span>
                        <span>{String(ed.published_at).slice(0, 16).replace('T', ' ')}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button variant="secondary" size="sm" onClick={() => handlePreview(ed)}>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Pratinjau</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleActive(ed)}
                      >
                        {ed.is_active ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Sembunyikan</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Tampilkan</span>
                          </>
                        )}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ed)}
                        title="Hapus edisi"
                        className="p-2 rounded-full border border-[#D5E4B6] text-[#6F7B68] hover:text-[#D13447] hover:border-[#D13447]/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Edisi Wrapped"
        description={`Yakin ingin menghapus edisi "${deleteTarget?.title}"? Buku Wrapped ini akan hilang dari dashboard mahasiswa terkait.`}
        confirmLabel="Hapus Edisi"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
