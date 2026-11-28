import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Plus,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  Card,
  Button,
  Input,
  Select,
  SearchBar,
  PageHeader,
  EmptyState,
} from '../components/ui/DesignSystem.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { TableSkeleton } from '../components/ui/Skeleton.tsx';
import type { PointTransaction, StudentProfile, SystemSettings } from '../types/index.ts';

interface PointsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

interface AcademicProgramRef {
  id: string;
  code: string;
  name: string;
}

interface AcademicClassRef {
  id: string;
  name: string;
  study_program_id: string;
  study_program_name?: string;
}

export function PointsPage({ onToast }: PointsPageProps) {
  const [transactions, setTransactions] = useState<PointTransaction[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [classes, setClasses] = useState<AcademicClassRef[]>([]);
  const [programs, setPrograms] = useState<AcademicProgramRef[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [awardOpen, setAwardOpen] = useState(false);
  const [targetType, setTargetType] = useState<'single' | 'selected' | 'class' | 'study_program'>(
    'selected'
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [awardScopeFilter, setAwardScopeFilter] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [source, setSource] = useState<'question' | 'critical_question' | 'discussion' | 'bonus'>(
    'question'
  );
  const [amount, setAmount] = useState(5);
  const [description, setDescription] = useState('');

  const [adjustTarget, setAdjustTarget] = useState<PointTransaction | null>(null);
  const [adjustReason, setAdjustReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadMeta = async () => {
    try {
      const [firstStudentRes, refRes, setRes] = await Promise.all([
        apiFetch<{ students: StudentProfile[]; pagination?: { totalPages: number } }>(
          '/api/admin/students?limit=100&page=1'
        ),
        apiFetch<{ programs: AcademicProgramRef[]; classes: AcademicClassRef[] }>(
          '/api/reference/academic'
        ),
        apiFetch<{ settings: SystemSettings }>('/api/admin/settings'),
      ]);

      let allStudents = [...firstStudentRes.students];
      const totalStudentPages = firstStudentRes.pagination?.totalPages ?? 1;
      if (totalStudentPages > 1) {
        const restPages = await Promise.all(
          Array.from({ length: totalStudentPages - 1 }, (_, idx) =>
            apiFetch<{ students: StudentProfile[] }>(
              `/api/admin/students?limit=100&page=${idx + 2}`
            )
          )
        );
        for (const res of restPages) {
          allStudents = allStudents.concat(res.students);
        }
      }

      allStudents.sort((a, b) => a.full_name.localeCompare(b.full_name, 'id'));
      setStudents(allStudents);
      setPrograms(refRes.programs);
      setClasses(refRes.classes);
      setSettings(setRes.settings);
    } catch {
      // ignore
    }
  };

  const loadTransactions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (sourceFilter) params.set('source', sourceFilter);
      params.set('page', String(page));
      params.set('limit', '20');
      const res = await apiFetch<{
        transactions: PointTransaction[];
        pagination: { totalPages: number };
      }>(`/api/admin/points?${params.toString()}`);
      setTransactions(res.transactions);
      setTotalPages(res.pagination.totalPages);
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeta();
  }, []);

  useEffect(() => {
    loadTransactions();
  }, [search, sourceFilter, page]);

  const handleSourceChange = (
    nextSource: 'question' | 'critical_question' | 'discussion' | 'bonus'
  ) => {
    setSource(nextSource);
    if (!settings) return;
    if (nextSource === 'question') setAmount(settings.points.question);
    else if (nextSource === 'critical_question') setAmount(settings.points.critical_question);
    else if (nextSource === 'discussion') setAmount(settings.points.discussion);
  };

  const studentById = useMemo(() => {
    const map = new Map<string, StudentProfile>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const filteredModalStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (awardScopeFilter.startsWith('program:')) {
        const programId = awardScopeFilter.slice('program:'.length);
        if (s.study_program_id !== programId) return false;
      } else if (awardScopeFilter.startsWith('class:')) {
        const classId = awardScopeFilter.slice('class:'.length);
        if (s.class_id !== classId) return false;
      }

      if (q) {
        const matchName = s.full_name.toLowerCase().includes(q);
        const matchNim = s.nim.toLowerCase().includes(q);
        if (!matchName && !matchNim) return false;
      }
      return true;
    });
  }, [students, awardScopeFilter, studentQuery]);

  const selectedStudentProfiles = useMemo(
    () => selectedIds.map((id) => studentById.get(id)).filter((s): s is StudentProfile => Boolean(s)),
    [selectedIds, studentById]
  );

  const toggleStudentSelection = (studentId: string) => {
    if (targetType === 'single') {
      setSelectedIds([studentId]);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleSelectAllFiltered = () => {
    if (filteredModalStudents.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const s of filteredModalStudents) next.add(s.id);
      return Array.from(next);
    });
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
  };

  const handleAwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((targetType === 'single' || targetType === 'selected') && selectedIds.length === 0) {
      onToast('error', 'Pilih minimal satu mahasiswa penerima poin.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ affectedCount: number }>('/api/admin/points/award', {
        method: 'POST',
        body: JSON.stringify({
          targetType,
          targetIds: selectedIds,
          source,
          amount,
          description,
        }),
      });
      onToast('success', `Poin berhasil diberikan kepada ${res.affectedCount} mahasiswa.`);
      setAwardOpen(false);
      setDescription('');
      setSelectedIds([]);
      setAwardScopeFilter('');
      setStudentQuery('');
      await loadTransactions();
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/admin/points/adjust', {
        method: 'POST',
        body: JSON.stringify({
          transactionId: adjustTarget.id,
          reason: adjustReason,
        }),
      });
      onToast('success', 'Transaksi penyesuaian poin tercatat dengan audit trail.');
      setAdjustTarget(null);
      setAdjustReason('');
      await loadTransactions();
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Poin Akademik"
        description="Berikan poin keaktifan secara individual atau massal. Koreksi menggunakan transaksi penyesuaian tanpa menghapus histori."
        actions={
          <Button
            onClick={() => {
              setTargetType('selected');
              setSelectedIds([]);
              setAwardScopeFilter('');
              setStudentQuery('');
              setDescription('');
              handleSourceChange('question');
              setAwardOpen(true);
            }}
            disabled={students.length === 0}
          >
            <Plus className="w-4 h-4" />
            <span>Berikan Poin</span>
          </Button>
        }
      />

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <SearchBar
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Cari mahasiswa, NIM, atau keterangan..."
          className="flex-1 min-w-[220px]"
        />
        <Select
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-full"
        >
          <option value="">Semua Sumber Poin</option>
          <option value="attendance">Kehadiran</option>
          <option value="assignment">Pengumpulan Tugas</option>
          <option value="question">Pertanyaan</option>
          <option value="critical_question">Pertanyaan Kritis</option>
          <option value="discussion">Kontribusi Diskusi</option>
          <option value="bonus">Poin Tambahan</option>
          <option value="adjustment">Penyesuaian / Koreksi</option>
        </Select>
      </Card>

      {/* Ledger Table */}
      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={6} />
          </div>
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={<Coins className="w-5 h-5" />}
            title="Belum ada transaksi poin"
            description="Transaksi poin akademik dari absensi, tugas, atau pemberian langsung akan tercatat di sini."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#D5E4B6] bg-[#F0F8DF]/70 text-xs font-semibold text-[#6F7B68]">
                    <th className="py-3.5 px-5">Waktu</th>
                    <th className="py-3.5 px-4">Mahasiswa</th>
                    <th className="py-3.5 px-4">Sumber</th>
                    <th className="py-3.5 px-4">Keterangan</th>
                    <th className="py-3.5 px-4 text-right">Poin</th>
                    <th className="py-3.5 px-5 text-right">Koreksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5E4B6]/70">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F0F8DF]/50 transition-colors">
                      <td className="py-3.5 px-5 text-xs text-[#6F7B68] tabular-nums whitespace-nowrap">
                        {String(t.created_at).slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-display font-bold text-[#20251D]">{t.student_name}</div>
                        <div className="text-xs text-[#6F7B68] tabular-nums">
                          {t.nim} · {t.class_name}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-bold text-[#6F7B68] uppercase">
                        {t.source.replace('_', ' ')}
                      </td>
                      <td className="py-3.5 px-4 text-[#20251D]">{t.description}</td>
                      <td
                        className={`py-3.5 px-4 text-right font-display font-bold tabular-nums ${
                          t.amount >= 0 ? 'text-[#3E7B27]' : 'text-[#D13447]'
                        }`}
                      >
                        {t.amount >= 0 ? `+${t.amount}` : t.amount}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {t.source !== 'adjustment' && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget(t);
                              setAdjustReason('');
                            }}
                            title="Buat transaksi pembatalan / koreksi"
                            className="font-display inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-[#6F7B68] hover:text-[#D13447] hover:bg-[#D13447]/10 rounded-full transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Koreksi</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-4 border-t border-[#D5E4B6] flex items-center justify-between text-xs text-[#6F7B68]">
              <span className="tabular-nums font-medium">
                Halaman {page} dari {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="p-2 rounded-full border border-[#D5E4B6] bg-white disabled:opacity-40 hover:border-[#B5D45D] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-2 rounded-full border border-[#D5E4B6] bg-white disabled:opacity-40 hover:border-[#B5D45D] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Award Points Modal */}
      <Modal
        open={awardOpen}
        title="Berikan Poin Akademik"
        subtitle="Filter kelas/prodi, cari mahasiswa, lalu pilih satu atau beberapa penerima poin."
        onClose={() => setAwardOpen(false)}
        maxWidthClass="max-w-xl"
        onSubmit={handleAwardSubmit}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setAwardOpen(false)}>
              Batal
            </Button>
            <Button
              type="submit"
              disabled={
                submitting ||
                ((targetType === 'single' || targetType === 'selected') && selectedIds.length === 0)
              }
            >
              {submitting
                ? 'Memproses...'
                : targetType === 'selected' && selectedIds.length > 0
                  ? `Kirim Poin (${selectedIds.length})`
                  : 'Kirim Poin'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
              Mode Penerima
            </label>
            <Select
              value={targetType}
              onChange={(e) => {
                const tt = e.target.value as 'single' | 'selected' | 'class' | 'study_program';
                setTargetType(tt);
                if (tt === 'single') {
                  setSelectedIds((prev) =>
                    prev[0] && studentById.has(prev[0])
                      ? [prev[0]]
                      : filteredModalStudents[0]
                        ? [filteredModalStudents[0].id]
                        : []
                  );
                } else if (tt === 'selected') {
                  setSelectedIds((prev) => prev.filter((id) => studentById.has(id)));
                } else if (tt === 'class') {
                  setSelectedIds(classes[0] ? [classes[0].id] : []);
                } else if (tt === 'study_program') {
                  setSelectedIds(programs[0] ? [programs[0].id] : []);
                }
              }}
              className="w-full"
            >
              <option value="selected">Beberapa Mahasiswa (Multi-Select)</option>
              <option value="single">Satu Mahasiswa</option>
              <option value="class">Seluruh Mahasiswa Dalam Satu Kelas</option>
              <option value="study_program">Seluruh Mahasiswa Dalam Satu Program Studi</option>
            </Select>
          </div>

          {(targetType === 'single' || targetType === 'selected') && (
            <div className="space-y-3">
              {/* Filter Kelas / Prodi + Pencarian Mahasiswa */}
              <div className="grid grid-cols-1 tablet:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                    Filter Kelas / Prodi
                  </label>
                  <Select
                    value={awardScopeFilter}
                    onChange={(e) => setAwardScopeFilter(e.target.value)}
                    className="w-full"
                  >
                    <option value="">Semua Kelas / Prodi</option>
                    {programs.length > 0 && (
                      <optgroup label="Program Studi">
                        {programs.map((p) => (
                          <option key={`program:${p.id}`} value={`program:${p.id}`}>
                            {p.code && p.code.toLowerCase() !== p.name.toLowerCase()
                              ? `${p.code} — ${p.name}`
                              : p.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {classes.length > 0 && (
                      <optgroup label="Kelas">
                        {classes.map((c) => (
                          <option key={`class:${c.id}`} value={`class:${c.id}`}>
                            {c.name}
                            {c.study_program_name &&
                            !c.name.toLowerCase().includes(c.study_program_name.toLowerCase())
                              ? ` (${c.study_program_name})`
                              : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                    Cari Mahasiswa
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#6F7B68] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      autoFocus
                      value={studentQuery}
                      onChange={(e) => setStudentQuery(e.target.value)}
                      placeholder="Cari nama atau NIM mahasiswa..."
                      className="w-full pl-9 pr-9 py-2.5 text-sm bg-white border border-[#D5E4B6] rounded-[16px] text-[#20251D] placeholder:text-[#6F7B68] focus:outline-none focus:border-[#B5D45D] focus:ring-2 focus:ring-[#B5D45D]/25 transition-all duration-150"
                    />
                    {studentQuery && (
                      <button
                        type="button"
                        onClick={() => setStudentQuery('')}
                        aria-label="Hapus pencarian"
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#6F7B68] hover:text-[#20251D] hover:bg-[#F0F8DF] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Selected Summary, Quick Actions & Chips */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#4E5849] tabular-nums">
                  {targetType === 'selected'
                    ? `${selectedStudentProfiles.length} mahasiswa terpilih`
                    : selectedStudentProfiles[0]
                      ? `Terpilih: ${selectedStudentProfiles[0].full_name}`
                      : 'Belum ada mahasiswa dipilih'}
                  <span className="text-[#6F7B68] font-normal">
                    {' '}
                    · {filteredModalStudents.length} tampil
                  </span>
                </span>

                {targetType === 'selected' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllFiltered}
                      disabled={filteredModalStudents.length === 0}
                      className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[#DCECB8] text-[#20251D] hover:bg-[#B5D45D] transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      {awardScopeFilter ? 'Pilih Semua di Kelas Ini' : 'Pilih Semua'}
                    </button>
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearSelection}
                        className="px-3 py-1.5 text-xs font-semibold rounded-full bg-white border border-[#D5E4B6] text-[#4E5849] hover:text-[#D13447] hover:border-[#D13447]/40 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Bersihkan Pilihan
                      </button>
                    )}
                  </div>
                )}
              </div>

              {targetType === 'selected' && selectedStudentProfiles.length > 0 && (
                <div className="max-h-24 overflow-y-auto p-2.5 rounded-[16px] bg-[#F0F8DF]/70 border border-[#D5E4B6] flex flex-wrap gap-1.5">
                  {selectedStudentProfiles.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-white border border-[#B5D45D] text-xs text-[#20251D]"
                    >
                      <span className="font-semibold max-w-[140px] truncate">{s.full_name}</span>
                      <span className="text-[11px] text-[#6F7B68] tabular-nums">{s.nim}</span>
                      <button
                        type="button"
                        onClick={() => toggleStudentSelection(s.id)}
                        aria-label={`Hapus ${s.full_name}`}
                        className="w-4 h-4 rounded-full flex items-center justify-center text-[#6F7B68] hover:text-[#D13447] hover:bg-[#D13447]/10 transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Scrollable Interactive Student List */}
              <div className="max-h-52 overflow-y-auto border border-[#D5E4B6] rounded-[16px] divide-y divide-[#D5E4B6]/60 bg-white">
                {filteredModalStudents.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-[#6F7B68]">
                    Tidak ada mahasiswa yang cocok dengan filter atau kata kunci tersebut.
                  </div>
                ) : (
                  filteredModalStudents.map((s) => {
                    const checked = selectedIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleStudentSelection(s.id)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          checked ? 'bg-[#F0F8DF]' : 'hover:bg-[#F0F8DF]/50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-5 h-5 border flex items-center justify-center shrink-0 transition-colors ${
                              targetType === 'single' ? 'rounded-full' : 'rounded-md'
                            } ${
                              checked
                                ? 'bg-[#B5D45D] border-[#84B327] text-[#171A17]'
                                : 'bg-white border-[#D5E4B6] text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#20251D] truncate">
                              {s.full_name}
                            </div>
                            <div className="text-[11px] text-[#6F7B68] tabular-nums truncate">
                              {s.nim} · {s.class_name ?? s.study_program_name ?? '-'}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-[#3E7B27] tabular-nums shrink-0">
                          {s.total_points} poin
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {targetType === 'class' && (
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">Pilih Kelas</label>
              <Select
                value={selectedIds[0] ?? ''}
                onChange={(e) => setSelectedIds([e.target.value])}
                className="w-full"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.study_program_name ? ` (${c.study_program_name})` : ''}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {targetType === 'study_program' && (
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Pilih Program Studi
              </label>
              <Select
                value={selectedIds[0] ?? ''}
                onChange={(e) => setSelectedIds([e.target.value])}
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

          <div className="grid grid-cols-1 tablet:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Sumber Poin
              </label>
              <Select
                value={source}
                onChange={(e) => handleSourceChange(e.target.value as any)}
                className="w-full"
              >
                <option value="question">Pertanyaan</option>
                <option value="critical_question">Pertanyaan Kritis</option>
                <option value="discussion">Kontribusi Diskusi</option>
                <option value="bonus">Poin Tambahan</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Jumlah Poin
              </label>
              <Input
                type="number"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">Keterangan</label>
            <Input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Aktif bertanya pada sesi Struktur Data"
            />
          </div>
        </div>
      </Modal>

      {/* Adjust/Reversal Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        title="Penyesuaian / Pembatalan Poin"
        subtitle={
          adjustTarget
            ? `Membatalkan transaksi ${
                adjustTarget.amount >= 0 ? `+${adjustTarget.amount}` : adjustTarget.amount
              } poin untuk ${adjustTarget.student_name}`
            : ''
        }
        onClose={() => setAdjustTarget(null)}
        onSubmit={handleAdjustSubmit}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setAdjustTarget(null)}>
              Batal
            </Button>
            <Button type="submit" variant="danger" disabled={submitting}>
              {submitting ? 'Memproses...' : 'Catat Penyesuaian'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-[#4E5849] leading-relaxed">
            Riwayat asli tetap tersimpan untuk kebutuhan audit. Sistem akan membuat transaksi
            penyesuaian baru sebesar{' '}
            <span className="font-bold text-[#20251D] tabular-nums">
              {adjustTarget ? -adjustTarget.amount : 0} poin
            </span>
            .
          </p>
          <div>
            <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
              Alasan Koreksi
            </label>
            <Input
              type="text"
              required
              autoFocus
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="Contoh: Salah input mahasiswa penerima"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
