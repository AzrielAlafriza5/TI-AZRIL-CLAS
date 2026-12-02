import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, RotateCcw, XCircle, Filter, GraduationCap, ClipboardList } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { Card, EmptyState, SearchBar, Select } from '../ui/DesignSystem.tsx';
import { TableSkeleton } from '../ui/Skeleton.tsx';
import type {
  ClassAssignmentMatrixResponse,
  ClassMatrixAssignment,
  ClassMatrixStudent,
  ClassMatrixSubmission,
} from '../../types/index.ts';

interface ClassAssignmentMatrixProps {
  refreshTrigger: number;
  onToast: (type: 'success' | 'error', text: string) => void;
  onSelectSubmission?: (
    student: ClassMatrixStudent,
    assignment: ClassMatrixAssignment,
    submission: ClassMatrixSubmission
  ) => void;
}

export function ClassAssignmentMatrix({
  refreshTrigger,
  onToast,
  onSelectSubmission,
}: ClassAssignmentMatrixProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [data, setData] = useState<ClassAssignmentMatrixResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);

  useEffect(() => {
    let active = true;
    const loadMatrix = async () => {
      setLoading(true);
      try {
        const qs = selectedClassId
          ? `?classId=${encodeURIComponent(selectedClassId)}`
          : '';
        const res = await apiFetch<ClassAssignmentMatrixResponse>(
          `/api/admin/assignments/class-matrix${qs}`
        );
        if (!active) return;
        setData(res);
        if (!selectedClassId && res.selectedClass?.id) {
          setSelectedClassId(res.selectedClass.id);
        }
      } catch (err: any) {
        if (active) onToast('error', err.message || 'Gagal memuat daftar tugas per kelas.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadMatrix();
    return () => {
      active = false;
    };
  }, [selectedClassId, refreshTrigger]);

  const submissionMap = useMemo(() => {
    const map = new Map<string, ClassMatrixSubmission>();
    if (!data) return map;
    for (const sub of data.submissions) {
      map.set(`${sub.student_id}:${sub.assignment_id}`, sub);
    }
    return map;
  }, [data]);

  const missingCountByAssignment = useMemo(() => {
    const counts = new Map<string, number>();
    if (!data) return counts;
    for (const a of data.assignments) {
      let missing = 0;
      for (const st of data.students) {
        if (!submissionMap.has(`${st.id}:${a.id}`)) {
          missing += 1;
        }
      }
      counts.set(a.id, missing);
    }
    return counts;
  }, [data, submissionMap]);

  const studentMissingCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (!data) return map;
    for (const st of data.students) {
      let missing = 0;
      for (const a of data.assignments) {
        if (!submissionMap.has(`${st.id}:${a.id}`)) {
          missing += 1;
        }
      }
      map.set(st.id, missing);
    }
    return map;
  }, [data, submissionMap]);

  const totalStudentsWithMissing = useMemo(() => {
    if (!data) return 0;
    return data.students.filter((st) => (studentMissingCounts.get(st.id) ?? 0) > 0).length;
  }, [data, studentMissingCounts]);

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.students.filter((st) => {
      if (onlyMissing && (studentMissingCounts.get(st.id) ?? 0) === 0) {
        return false;
      }
      if (q) {
        return (
          st.full_name.toLowerCase().includes(q) ||
          st.nim.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, search, onlyMissing, studentMissingCounts]);

  const renderCell = (student: ClassMatrixStudent, assignment: ClassMatrixAssignment) => {
    const sub = submissionMap.get(`${student.id}:${assignment.id}`);

    if (!sub) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#D13447]/10 text-[#D13447] text-xs font-semibold whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Belum</span>
        </span>
      );
    }

    const baseButtonCls = onSelectSubmission
      ? 'cursor-pointer hover:opacity-85 transition-opacity'
      : '';

    if (sub.status === 'graded') {
      return (
        <button
          type="button"
          onClick={() => onSelectSubmission?.(student, assignment, sub)}
          title={`${assignment.title} · Nilai: ${sub.score ?? '-'} (+${sub.awarded_points} poin)`}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#DCECB8] text-[#3E7B27] text-xs font-semibold whitespace-nowrap tabular-nums ${baseButtonCls}`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{sub.score !== null ? `Sudah (${sub.score})` : 'Sudah'}</span>
        </button>
      );
    }

    if (sub.status === 'late') {
      return (
        <button
          type="button"
          onClick={() => onSelectSubmission?.(student, assignment, sub)}
          title={`${assignment.title} · Dikumpulkan terlambat (klik untuk nilai)`}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#C27C0A]/15 text-[#C27C0A] text-xs font-semibold whitespace-nowrap ${baseButtonCls}`}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Terlambat</span>
        </button>
      );
    }

    if (sub.status === 'revision') {
      return (
        <button
          type="button"
          onClick={() => onSelectSubmission?.(student, assignment, sub)}
          title={`${assignment.title} · Perlu revisi`}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#D13447]/10 text-[#D13447] text-xs font-semibold whitespace-nowrap ${baseButtonCls}`}
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Revisi</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => onSelectSubmission?.(student, assignment, sub)}
        title={`${assignment.title} · Menunggu penilaian (klik untuk nilai)`}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#B5D45D]/35 text-[#20251D] text-xs font-semibold whitespace-nowrap ${baseButtonCls}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#3E7B27]" aria-hidden="true" />
        <span>Sudah</span>
      </button>
    );
  };

  if (loading && !data) {
    return (
      <Card>
        <TableSkeleton rows={6} />
      </Card>
    );
  }

  if (!data || data.classes.length === 0) {
    return (
      <EmptyState
        icon={<GraduationCap className="w-5 h-5" />}
        title="Belum ada kelas tersedia"
        description="Tambahkan program studi dan kelas terlebih dahulu untuk melihat daftar tugas per kelas."
      />
    );
  }

  return (
    <Card className="p-0 overflow-hidden">
      {/* Controls & Class Selector */}
      <div className="p-5 tablet:p-6 border-b border-[#D5E4B6] space-y-4">
        <div className="flex flex-col desktop:flex-row desktop:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base tablet:text-lg font-bold text-[#20251D]">
              Daftar Tugas per Kelas{data.selectedClass ? ` — ${data.selectedClass.name}` : ''}
            </h2>
            <p className="text-xs text-[#6F7B68] mt-1 tabular-nums">
              {data.students.length} mahasiswa
              <span className="mx-1.5" aria-hidden="true">·</span>
              {data.assignments.length} tugas
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className={totalStudentsWithMissing > 0 ? 'text-[#D13447] font-semibold' : 'text-[#3E7B27] font-semibold'}>
                {totalStudentsWithMissing > 0
                  ? `${totalStudentsWithMissing} mahasiswa belum lengkap`
                  : 'Semua tugas lengkap'}
              </span>
            </p>
          </div>

          <div className="flex flex-col tablet:flex-row items-stretch tablet:items-center gap-2.5">
            <Select
              aria-label="Pilih Kelas"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full tablet:w-56 font-display font-semibold"
            >
              {data.classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.study_program_code || cls.study_program_name})
                </option>
              ))}
            </Select>

            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Cari nama mahasiswa..."
              className="w-full tablet:w-56"
            />

            <button
              type="button"
              onClick={() => setOnlyMissing((v) => !v)}
              className={`font-display inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[16px] text-xs font-semibold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                onlyMissing
                  ? 'bg-[#171A17] text-[#B5D45D] border-[#171A17]'
                  : 'bg-white text-[#4E5849] border-[#D5E4B6] hover:border-[#B5D45D] hover:bg-[#F0F8DF]/60'
              }`}
            >
              <Filter className="w-3.5 h-3.5 shrink-0" />
              <span>Hanya yang Belum</span>
            </button>
          </div>
        </div>

        {/* Quick Class Switcher Tabs when <= 8 classes */}
        {data.classes.length > 1 && data.classes.length <= 8 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {data.classes.map((cls) => {
              const active = cls.id === selectedClassId;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setSelectedClassId(cls.id)}
                  className={`font-display px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#B5D45D] text-[#171A17]'
                      : 'bg-[#F0F8DF] text-[#4E5849] border border-[#D5E4B6] hover:border-[#B5D45D] hover:text-[#20251D]'
                  }`}
                >
                  {cls.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Matrix Table */}
      {loading ? (
        <div className="p-6">
          <TableSkeleton rows={6} />
        </div>
      ) : data.students.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<GraduationCap className="w-5 h-5" />}
            title="Belum ada mahasiswa di kelas ini"
            description={`Kelas ${data.selectedClass?.name ?? ''} belum memiliki mahasiswa terdaftar.`}
          />
        </div>
      ) : data.assignments.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<ClipboardList className="w-5 h-5" />}
            title="Belum ada tugas untuk kelas ini"
            description={`Buat tugas baru dan pilih kelas ${data.selectedClass?.name ?? ''} agar daftar pengumpulan muncul di sini.`}
          />
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-[#6F7B68]">
          {onlyMissing && !search
            ? 'Semua mahasiswa di kelas ini sudah mengumpulkan seluruh tugas.'
            : 'Tidak ada mahasiswa yang cocok dengan pencarian.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D5E4B6] bg-[#F0F8DF]/80 text-xs font-semibold text-[#4E5849]">
                <th className="py-3 px-2 w-12 min-w-[48px] max-w-[48px] text-center sticky left-0 z-20 bg-[#F0F8DF] border-r border-[#D5E4B6]/70">
                  No
                </th>
                <th className="py-3 px-4 min-w-[200px] sticky left-12 z-20 bg-[#F0F8DF] border-r border-[#D5E4B6]">
                  Nama Mahasiswa
                </th>
                {data.assignments.map((a) => {
                  const missing = missingCountByAssignment.get(a.id) ?? 0;
                  return (
                    <th
                      key={a.id}
                      title={`${a.title} · Deadline: ${String(a.deadline).replace('T', ' ')}`}
                      className="py-2.5 px-3.5 min-w-[120px] whitespace-nowrap align-top"
                    >
                      <div className="font-display font-bold text-[#20251D]">{a.label}</div>
                      <div className="text-[11px] font-normal text-[#6F7B68] max-w-[130px] truncate mt-0.5">
                        {a.title}
                      </div>
                      <div
                        className={`text-[11px] font-semibold tabular-nums mt-0.5 ${
                          missing > 0 ? 'text-[#D13447]' : 'text-[#3E7B27]'
                        }`}
                      >
                        {missing > 0 ? `${missing} belum` : 'Lengkap'}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5E4B6]/70 text-sm">
              {filteredStudents.map((st, idx) => (
                <tr key={st.id} className="group hover:bg-[#F0F8DF]/50 transition-colors">
                  <td className="py-3 px-2 w-12 min-w-[48px] max-w-[48px] text-center text-xs text-[#6F7B68] tabular-nums sticky left-0 z-10 bg-white group-hover:bg-[#F7FBEF] border-r border-[#D5E4B6]/70">
                    {idx + 1}
                  </td>
                  <td
                    title={`NIM: ${st.nim}`}
                    className="py-3 px-4 font-display font-bold text-[#20251D] whitespace-nowrap sticky left-12 z-10 bg-white group-hover:bg-[#F7FBEF] border-r border-[#D5E4B6]"
                  >
                    {st.full_name}
                  </td>
                  {data.assignments.map((a) => (
                    <td key={a.id} className="py-3 px-3.5 whitespace-nowrap">
                      {renderCell(st, a)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
