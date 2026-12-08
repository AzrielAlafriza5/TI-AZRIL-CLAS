import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  Save,
  CheckCircle2,
  Clock,
  XCircle,
  Percent,
  MapPin,
  Plus,
  Users,
  Lock,
  Unlock,
  Pencil,
  Trash2,
  RefreshCw,
  FileSpreadsheet,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  Card,
  StatCard,
  Button,
  Input,
  Select,
  Textarea,
  SearchBar,
  PageHeader,
  SegmentedControl,
  EmptyState,
} from '../components/ui/DesignSystem.tsx';
import { Modal, ConfirmDialog } from '../components/ui/Modal.tsx';
import { AttendanceStatusIndicator, StudentStatusIndicator } from '../components/ui/StatusBadge.tsx';
import { TableSkeleton } from '../components/ui/Skeleton.tsx';
import { AttendanceExcelImportPanel } from '../components/admin/AttendanceExcelImportPanel.tsx';
import { ResetAttendanceModal } from '../components/admin/ResetAttendanceModal.tsx';
import type {
  AttendanceStatus,
  AuthUser,
  OfflineAttendanceSession,
  StudentStatus,
} from '../types/index.ts';

interface AttendancePageProps {
  user: AuthUser;
  onToast: (type: 'success' | 'error', text: string) => void;
}

function getJakartaTodayDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getDefaultJakartaTimeRange(): { startTime: string; endTime: string } {
  const nowStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date());
  const [hStr, mStr] = nowStr.split(':');
  const totalMins = Number(hStr) * 60 + Number(mStr);
  const safeStartMins = Math.min(totalMins, 23 * 60 + 45);
  const startH = String(Math.floor(safeStartMins / 60)).padStart(2, '0');
  const startM = String(safeStartMins % 60).padStart(2, '0');
  const endMins = Math.min(23 * 60 + 59, safeStartMins + 120);
  const endH = String(Math.floor(endMins / 60)).padStart(2, '0');
  const endM = String(endMins % 60).padStart(2, '0');
  return { startTime: `${startH}:${startM}`, endTime: `${endH}:${endM}` };
}

function formatOfflineSessionStatus(status: OfflineAttendanceSession['runtime_status']): {
  label: string;
  cls: string;
} {
  if (status === 'open') {
    return {
      label: 'Sedang Dibuka',
      cls: 'text-[#2D6818] bg-[#DCECB8] border-[#B5D45D]',
    };
  }
  if (status === 'upcoming') {
    return {
      label: 'Dijadwalkan',
      cls: 'text-[#9A6005] bg-[#FEF3C7] border-[#FCD34D]',
    };
  }
  if (status === 'closed') {
    return {
      label: 'Ditutup Admin',
      cls: 'text-[#D13447] bg-[#D13447]/10 border-[#D13447]/30',
    };
  }
  return {
    label: 'Waktu Berakhir',
    cls: 'text-[#6F7B68] bg-[#F0F8DF] border-[#D5E4B6]',
  };
}

export function AttendancePage({ user, onToast }: AttendancePageProps) {
  const isAdmin = user.role === 'admin';

  // Student Attendance State
  const [studentRecords, setStudentRecords] = useState<any[]>([]);
  const [studentSummary, setStudentSummary] = useState({
    hadir: 0,
    izin: 0,
    sakit: 0,
    alpha: 0,
    total: 0,
    rate: 0,
  });
  const [studentOfflineSessions, setStudentOfflineSessions] = useState<OfflineAttendanceSession[]>(
    []
  );
  const [hadirPoints, setHadirPoints] = useState(10);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  // Admin View Mode & Offline Sessions State
  const [adminTab, setAdminTab] = useState<'offline' | 'manual' | 'import'>('offline');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [offlineSessions, setOfflineSessions] = useState<OfflineAttendanceSession[]>([]);
  const [offlineLoading, setOfflineLoading] = useState(true);

  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<OfflineAttendanceSession | null>(null);
  const [sessionSubmitting, setSessionSubmitting] = useState(false);
  const [sessionForm, setSessionForm] = useState(() => {
    const { startTime, endTime } = getDefaultJakartaTimeRange();
    return {
      title: '',
      location: '',
      notes: '',
      attendance_date: getJakartaTodayDate(),
      meeting_number: 1,
      start_time: startTime,
      end_time: endTime,
      target_all_classes: true,
      class_ids: [] as string[],
    };
  });

  const [attendeesModal, setAttendeesModal] = useState<{
    open: boolean;
    session: OfflineAttendanceSession | null;
    attendees: Array<any>;
    loading: boolean;
    search: string;
  }>({
    open: false,
    session: null,
    attendees: [],
    loading: false,
    search: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<OfflineAttendanceSession | null>(null);

  // Admin Manual Attendance State
  const [programs, setPrograms] = useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = useState<
    Array<{ id: string; name: string; study_program_id: string; study_program_name?: string }>
  >([]);

  const [studyProgramId, setStudyProgramId] = useState('');
  const [classId, setClassId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(getJakartaTodayDate);
  const [meetingNumber, setMeetingNumber] = useState(1);

  const [roster, setRoster] = useState<Array<any>>([]);
  const [counts, setCounts] = useState({ hijau: 0, netral: 0, merah: 0 });
  const [includeAfk, setIncludeAfk] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'netral' | 'hijau'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadStudentData = async () => {
    setLoading(true);
    try {
      const [attRes, offRes] = await Promise.all([
        apiFetch<{ records: any[]; summary: any }>('/api/student/attendance'),
        apiFetch<{ sessions: OfflineAttendanceSession[]; hadirPoints: number }>(
          '/api/student/attendance/offline'
        ),
      ]);
      setStudentRecords(attRes.records);
      setStudentSummary(attRes.summary);
      setStudentOfflineSessions(offRes.sessions);
      setHadirPoints(offRes.hadirPoints ?? 10);
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadOfflineSessions = async () => {
    setOfflineLoading(true);
    try {
      const res = await apiFetch<{ sessions: OfflineAttendanceSession[] }>(
        '/api/admin/attendance/offline'
      );
      setOfflineSessions(res.sessions);
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setOfflineLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) {
      loadStudentData();
      return;
    }

    loadOfflineSessions();
    apiFetch<{ programs: any[]; classes: any[] }>('/api/reference/academic')
      .then((res) => {
        setPrograms(res.programs);
        setClasses(res.classes);
        if (res.classes[0]) {
          setStudyProgramId(res.classes[0].study_program_id);
          setClassId(res.classes[0].id);
        } else {
          setLoading(false);
        }
      })
      .catch(() => setLoading(false));
  }, [isAdmin]);

  const loadAttendance = async () => {
    if (!isAdmin || !classId) {
      setRoster([]);
      setCounts({ hijau: 0, netral: 0, merah: 0 });
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        classId,
        date: attendanceDate,
        meetingNumber: String(meetingNumber),
        includeAfk: includeAfk ? '1' : '0',
      });
      const res = await apiFetch<{
        students: Array<any & { student_status?: StudentStatus }>;
        counts?: { hijau: number; netral: number; merah: number };
      }>(`/api/admin/attendance?${qs.toString()}`);
      setRoster(res.students);
      if (res.counts) {
        setCounts(res.counts);
      }
      const map: Record<string, AttendanceStatus> = {};
      for (const s of res.students) {
        map[s.student_id] = s.attendance_status || 'hadir';
      }
      setStatuses(map);
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) loadAttendance();
  }, [isAdmin, classId, attendanceDate, meetingNumber, includeAfk]);

  // Student check-in handler
  const handleStudentCheckIn = async (sessionId: string) => {
    setCheckingInId(sessionId);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/student/attendance/offline/${sessionId}/checkin`,
        { method: 'POST' }
      );
      onToast('success', res.message);
      await loadStudentData();
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setCheckingInId(null);
    }
  };

  // Admin offline modal handlers
  const openCreateOfflineModal = () => {
    const { startTime, endTime } = getDefaultJakartaTimeRange();
    setEditingSession(null);
    setSessionForm({
      title: '',
      location: '',
      notes: '',
      attendance_date: getJakartaTodayDate(),
      meeting_number: 1,
      start_time: startTime,
      end_time: endTime,
      target_all_classes: true,
      class_ids: classes.map((c) => c.id),
    });
    setSessionModalOpen(true);
  };

  const openEditOfflineModal = (session: OfflineAttendanceSession) => {
    setEditingSession(session);
    setSessionForm({
      title: session.title,
      location: session.location || '',
      notes: session.notes || '',
      attendance_date: session.attendance_date,
      meeting_number: session.meeting_number,
      start_time: String(session.start_at).slice(11, 16) || '08:00',
      end_time: String(session.end_at).slice(11, 16) || '23:59',
      target_all_classes: session.target_all_classes,
      class_ids: session.targets?.map((t) => t.class_id) ?? classes.map((c) => c.id),
    });
    setSessionModalOpen(true);
  };

  const handleSaveOfflineSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionForm.target_all_classes && sessionForm.class_ids.length === 0) {
      onToast('error', 'Pilih minimal satu kelas target atau aktifkan Semua Kelas.');
      return;
    }
    setSessionSubmitting(true);
    try {
      if (editingSession) {
        await apiFetch(`/api/admin/attendance/offline/${editingSession.id}`, {
          method: 'PATCH',
          body: JSON.stringify(sessionForm),
        });
        onToast('success', 'Jadwal absensi luring diperbarui.');
      } else {
        await apiFetch('/api/admin/attendance/offline', {
          method: 'POST',
          body: JSON.stringify(sessionForm),
        });
        onToast('success', 'Jadwal absensi luring berhasil dibuat untuk mahasiswa.');
      }
      setSessionModalOpen(false);
      setAdminTab('offline');
      await loadOfflineSessions();
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setSessionSubmitting(false);
    }
  };

  const handleToggleSessionActive = async (session: OfflineAttendanceSession) => {
    try {
      await apiFetch(`/api/admin/attendance/offline/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !session.is_active }),
      });
      onToast(
        'success',
        session.is_active
          ? 'Sesi absensi luring ditutup.'
          : 'Sesi absensi luring dibuka kembali.'
      );
      await loadOfflineSessions();
    } catch (err: any) {
      onToast('error', err.message);
    }
  };

  const handleDeleteOfflineSession = async () => {
    if (!deleteTarget) return;
    setSessionSubmitting(true);
    try {
      await apiFetch(`/api/admin/attendance/offline/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      onToast('success', 'Jadwal absensi luring dihapus.');
      setDeleteTarget(null);
      await loadOfflineSessions();
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setSessionSubmitting(false);
    }
  };

  const openAttendeesModal = async (session: OfflineAttendanceSession) => {
    setAttendeesModal({
      open: true,
      session,
      attendees: [],
      loading: true,
      search: '',
    });
    try {
      const res = await apiFetch<{ attendees: any[] }>(
        `/api/admin/attendance/offline/${session.id}/attendees`
      );
      setAttendeesModal((prev) => ({
        ...prev,
        attendees: res.attendees,
        loading: false,
      }));
    } catch (err: any) {
      onToast('error', err.message);
      setAttendeesModal((prev) => ({ ...prev, loading: false }));
    }
  };

  // Manual attendance helpers
  const visibleRoster = roster.filter((s) => {
    if (statusFilter !== 'all' && s.student_status !== statusFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        String(s.full_name ?? '')
          .toLowerCase()
          .includes(q) ||
        String(s.nim ?? '')
          .toLowerCase()
          .includes(q)
      );
    }
    return true;
  });

  const handleMarkAll = (st: AttendanceStatus) => {
    setStatuses((prev) => {
      const next = { ...prev };
      for (const s of visibleRoster) next[s.student_id] = st;
      return next;
    });
  };

  const handleSave = async () => {
    if (!classId || roster.length === 0) return;
    setSaving(true);
    try {
      const records = roster.map((s) => ({
        student_id: s.student_id,
        status: statuses[s.student_id] || 'hadir',
      }));
      const res = await apiFetch<{ savedCount: number }>('/api/admin/attendance/manual', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          attendanceDate,
          meetingNumber,
          records,
        }),
      });
      onToast(
        'success',
        `Absensi disimpan (${res.savedCount} perubahan dicatat dan poin dihitung otomatis).`
      );
      await Promise.all([loadAttendance(), loadOfflineSessions()]);
    } catch (err: any) {
      onToast('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="space-y-6 pb-24 desktop:pb-0">
        <PageHeader
          title="Absensi & Riwayat Kehadiran"
          description="Lakukan absensi luring saat sesi kelas dibuka dan pantau ringkasan kehadiran Anda."
          actions={
            <Button variant="outline" size="sm" onClick={loadStudentData} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </Button>
          }
        />

        {/* Student Offline Check-In Section */}
        <Card className="p-0 overflow-hidden">
          <div className="px-5 py-4 tablet:px-6 tablet:py-5 border-b border-[#D5E4B6] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#DCECB8] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5 text-[#20251D]" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#20251D]">Absensi Luring</h2>
                <p className="text-xs text-[#6F7B68]">
                  Tekan tombol Hadir ketika sesi luring untuk kelas Anda sedang berlangsung.
                </p>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={2} />
            </div>
          ) : studentOfflineSessions.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6F7B68]">
              Belum ada jadwal absensi luring untuk kelas Anda saat ini.
            </div>
          ) : (
            <div className="divide-y divide-[#D5E4B6]/70">
              {studentOfflineSessions.map((s) => {
                const isOpen = s.runtime_status === 'open';
                const statusInfo = formatOfflineSessionStatus(s.runtime_status);
                const startHm = String(s.start_at).slice(11, 16);
                const endHm = String(s.end_at).slice(11, 16);
                return (
                  <div
                    key={s.id}
                    className={`p-5 tablet:px-6 flex flex-col tablet:flex-row tablet:items-center justify-between gap-4 transition-colors ${
                      isOpen && !s.has_checked_in ? 'bg-[#F0F8DF]/70' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm tablet:text-base font-bold text-[#20251D]">
                          {s.title}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                            s.has_checked_in
                              ? 'text-[#2D6818] bg-[#DCECB8] border-[#B5D45D]'
                              : statusInfo.cls
                          }`}
                        >
                          {s.has_checked_in ? 'Sudah Hadir' : statusInfo.label}
                        </span>
                      </div>
                      <div className="text-xs text-[#4E5849] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>Pertemuan {s.meeting_number}</span>
                        <span aria-hidden="true">·</span>
                        <span>{s.attendance_date}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {startHm}–{endHm} WIB
                        </span>
                        {s.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#20251D]">{s.location}</span>
                          </>
                        )}
                      </div>
                      {s.notes && <p className="text-xs text-[#6F7B68] leading-relaxed">{s.notes}</p>}
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {s.has_checked_in ? (
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#DCECB8] border border-[#B5D45D] text-xs font-bold text-[#20251D]">
                          <CheckCircle2 className="w-4 h-4 text-[#3E7B27]" />
                          <span>
                            Hadir Tercatat{hadirPoints > 0 ? ` (+${hadirPoints} Poin)` : ''}
                          </span>
                        </div>
                      ) : isOpen ? (
                        <Button
                          onClick={() => handleStudentCheckIn(s.id)}
                          disabled={checkingInId === s.id}
                          className="w-full tablet:w-auto"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{checkingInId === s.id ? 'Mencatat...' : 'Hadir'}</span>
                        </Button>
                      ) : s.runtime_status === 'upcoming' ? (
                        <Button variant="outline" disabled className="w-full tablet:w-auto">
                          <Clock className="w-4 h-4" />
                          <span>Dibuka {startHm} WIB</span>
                        </Button>
                      ) : (
                        <span className="text-xs font-semibold text-[#6F7B68]">
                          {s.runtime_status === 'closed' ? 'Sesi ditutup' : 'Waktu berakhir'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <div className="grid grid-cols-2 desktop:grid-cols-4 gap-4">
          <StatCard
            label="Tingkat Kehadiran"
            value={`${studentSummary.rate}%`}
            sublabel={`${studentSummary.total} Pertemuan tercatat`}
            icon={<Percent className="w-5 h-5" />}
            variant="soft"
          />
          <StatCard
            label="Hadir"
            value={studentSummary.hadir}
            sublabel="Pertemuan hadir penuh"
            icon={<CheckCircle2 className="w-5 h-5 text-[#3E7B27]" />}
          />
          <StatCard
            label="Izin & Sakit"
            value={studentSummary.izin + studentSummary.sakit}
            sublabel={`${studentSummary.izin} Izin · ${studentSummary.sakit} Sakit`}
            icon={<Clock className="w-5 h-5 text-[#C27C0A]" />}
          />
          <StatCard
            label="Alpha"
            value={studentSummary.alpha}
            sublabel="Tanpa keterangan"
            icon={<XCircle className="w-5 h-5 text-[#D13447]" />}
          />
        </div>

        <Card className="p-0 overflow-hidden">
          <div className="px-6 py-5 border-b border-[#D5E4B6] flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-[#3E7B27]" />
            <h2 className="font-display text-base font-bold text-[#20251D]">Log Pertemuan</h2>
          </div>

          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={5} />
            </div>
          ) : studentRecords.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6F7B68]">
              Belum ada catatan absensi untuk kelas Anda.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#D5E4B6] bg-[#F0F8DF]/70 text-xs font-semibold text-[#6F7B68]">
                    <th className="py-3.5 px-5">Pertemuan</th>
                    <th className="py-3.5 px-5">Tanggal</th>
                    <th className="py-3.5 px-5">Kelas</th>
                    <th className="py-3.5 px-5">Sumber</th>
                    <th className="py-3.5 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5E4B6]/70">
                  {studentRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F0F8DF]/50 transition-colors">
                      <td className="py-3.5 px-5 font-display font-bold text-[#20251D] tabular-nums">
                        Pertemuan {r.meeting_number}
                      </td>
                      <td className="py-3.5 px-5 text-[#6F7B68] tabular-nums">{r.attendance_date}</td>
                      <td className="py-3.5 px-5 text-[#20251D]">{r.class_name}</td>
                      <td className="py-3.5 px-5 text-xs text-[#6F7B68] capitalize">
                        {r.source === 'luring' ? 'Absensi Luring' : r.source}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <AttendanceStatusIndicator status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    );
  }

  const filteredClasses = studyProgramId
    ? classes.filter((c) => c.study_program_id === studyProgramId)
    : classes;

  const filteredAttendees = attendeesModal.attendees.filter((a) => {
    if (!attendeesModal.search.trim()) return true;
    const q = attendeesModal.search.trim().toLowerCase();
    return (
      String(a.full_name ?? '')
        .toLowerCase()
        .includes(q) ||
      String(a.nim ?? '')
        .toLowerCase()
        .includes(q) ||
      String(a.class_name ?? '')
        .toLowerCase()
        .includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-24 desktop:pb-0">
      <PageHeader
        title="Absensi & Jadwal Luring"
        description="Jadwalkan sesi absensi luring untuk mahasiswa, kelola checklist manual, atau impor absensi Excel untuk berapa pun jumlah minggu."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setResetModalOpen(true)}
              className="whitespace-nowrap text-[#D13447] border-[#D13447]/40 hover:bg-[#D13447]/10 hover:text-[#D13447]"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus Semua Absensi</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => setAdminTab('import')}
              className="whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Impor Absensi</span>
            </Button>
            <Button onClick={openCreateOfflineModal} className="whitespace-nowrap">
              <Plus className="w-4 h-4" />
              <span>Jadwalkan Absensi Luring</span>
            </Button>
          </div>
        }
      />

      <SegmentedControl
        value={adminTab}
        onChange={setAdminTab}
        options={[
          {
            id: 'offline',
            label: `Jadwal Absensi Luring (${offlineSessions.length})`,
            icon: <MapPin className="w-3.5 h-3.5" />,
          },
          {
            id: 'manual',
            label: 'Checklist Manual',
            icon: <CalendarCheck className="w-3.5 h-3.5" />,
          },
          {
            id: 'import',
            label: 'Impor Absensi (Excel)',
            icon: <FileSpreadsheet className="w-3.5 h-3.5" />,
          },
        ]}
      />

      {adminTab === 'offline' ? (
        offlineLoading ? (
          <Card>
            <TableSkeleton rows={4} />
          </Card>
        ) : offlineSessions.length === 0 ? (
          <EmptyState
            icon={<MapPin className="w-5 h-5" />}
            title="Belum ada jadwal absensi luring"
            description="Buat jadwal absensi luring agar mahasiswa dari semua kelas bisa langsung menekan tombol Hadir di menu Absensi."
            action={
              <Button onClick={openCreateOfflineModal}>
                <Plus className="w-4 h-4" />
                <span>Jadwalkan Absensi Luring</span>
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {offlineSessions.map((s) => {
              const statusInfo = formatOfflineSessionStatus(s.runtime_status);
              const startHm = String(s.start_at).slice(11, 16);
              const endHm = String(s.end_at).slice(11, 16);
              const targetLabel = s.target_all_classes
                ? 'Semua Kelas'
                : s.targets?.map((t) => t.class_name).join(', ') || 'Kelas Terpilih';

              return (
                <Card
                  key={s.id}
                  className="p-5 flex flex-col desktop:flex-row desktop:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusInfo.cls}`}
                      >
                        {statusInfo.label}
                      </span>
                      <span className="text-xs font-semibold text-[#4E5849] tabular-nums">
                        Pertemuan {s.meeting_number} · {s.attendance_date} · {startHm}–{endHm} WIB
                      </span>
                    </div>

                    <h3 className="font-display text-base font-bold text-[#20251D]">{s.title}</h3>

                    <div className="text-xs text-[#6F7B68] flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>Target: {targetLabel}</span>
                      {s.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Lokasi: {s.location}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#3E7B27] tabular-nums">
                        {s.checked_in_count ?? 0} / {s.target_student_count ?? 0} Hadir
                      </span>
                      {(s.luring_count ?? 0) > 0 && (
                        <span className="text-[#4E5849] tabular-nums">
                          ({s.luring_count} via tombol Hadir)
                        </span>
                      )}
                    </div>

                    {s.notes && <p className="text-xs text-[#4E5849]">{s.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button variant="secondary" size="sm" onClick={() => openAttendeesModal(s)}>
                      <Users className="w-3.5 h-3.5" />
                      <span>Daftar Hadir ({s.checked_in_count ?? 0})</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleSessionActive(s)}
                    >
                      {s.is_active ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Tutup</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Buka Lagi</span>
                        </>
                      )}
                    </Button>
                    <button
                      type="button"
                      onClick={() => openEditOfflineModal(s)}
                      title="Edit Jadwal"
                      className="p-2 rounded-full border border-[#D5E4B6] text-[#4E5849] hover:text-[#20251D] hover:border-[#B5D45D] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(s)}
                      title="Hapus Jadwal"
                      className="p-2 rounded-full border border-[#D5E4B6] text-[#6F7B68] hover:text-[#D13447] hover:border-[#D13447]/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : adminTab === 'manual' ? (
        <>
          {/* Manual Controls */}
          <Card className="grid grid-cols-1 tablet:grid-cols-2 desktop:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Program Studi
              </label>
              <Select
                value={studyProgramId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setStudyProgramId(pid);
                  const nextClasses = pid
                    ? classes.filter((c) => c.study_program_id === pid)
                    : classes;
                  setClassId(nextClasses[0]?.id ?? '');
                }}
                className="w-full"
              >
                <option value="">Semua Program Studi</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">Kelas</label>
              <Select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full"
              >
                <option value="">Pilih Kelas</option>
                {filteredClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">Tanggal</label>
              <Input
                type="date"
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Pertemuan Ke-
              </label>
              <Input
                type="number"
                min={1}
                value={meetingNumber}
                onChange={(e) => setMeetingNumber(Math.max(1, Number(e.target.value)))}
                className="tabular-nums"
              />
            </div>
          </Card>

          {/* Checklist Table */}
          <Card className="p-0 overflow-hidden">
            <div className="px-6 py-5 border-b border-[#D5E4B6] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="w-4 h-4 text-[#3E7B27]" />
                    <span className="font-display text-base font-bold text-[#20251D]">
                      Checklist Kehadiran ({visibleRoster.length} Mahasiswa)
                    </span>
                  </div>
                  {classId && (
                    <p className="text-xs text-[#6F7B68] mt-1 tabular-nums">
                      Aktif: {counts.netral} · Lulus (Hijau): {counts.hijau}
                      {counts.merah > 0 &&
                        ` · AFK (Merah): ${counts.merah} ${includeAfk ? '(ditampilkan)' : '(disembunyikan)'}`}
                      {' · '}Mahasiswa Dispen tercatat sebagai Hadir
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => handleMarkAll('hadir')}>
                    Tandai Semua Hadir
                  </Button>
                  <Button size="sm" disabled={saving || roster.length === 0} onClick={handleSave}>
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Absensi'}</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <SearchBar
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Cari NIM atau nama..."
                    className="w-full tablet:w-56"
                  />

                  <div className="flex items-center p-1 bg-[#F0F8DF] border border-[#D5E4B6] rounded-full">
                    {[
                      { id: 'all', label: 'Semua' },
                      { id: 'netral', label: 'Aktif' },
                      { id: 'hijau', label: 'Lulus (Hijau)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStatusFilter(opt.id as 'all' | 'netral' | 'hijau')}
                        className={`font-display px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                          statusFilter === opt.id
                            ? 'bg-[#171A17] text-[#B5D45D]'
                            : 'text-[#4E5849] hover:text-[#20251D]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#20251D] cursor-pointer select-none px-3.5 py-2 rounded-full bg-[#F0F8DF] border border-[#D5E4B6] hover:border-[#B5D45D] transition-colors">
                  <input
                    type="checkbox"
                    checked={includeAfk}
                    onChange={(e) => setIncludeAfk(e.target.checked)}
                    className="accent-[#171A17] w-3.5 h-3.5 rounded cursor-pointer"
                  />
                  <span>Tampilkan juga Mahasiswa AFK / Merah ({counts.merah})</span>
                </label>
              </div>
            </div>

            {loading ? (
              <div className="p-6">
                <TableSkeleton rows={5} />
              </div>
            ) : roster.length === 0 ? (
              <div className="p-12 text-center text-sm text-[#6F7B68]">
                {classId && counts.merah > 0 && !includeAfk
                  ? 'Semua mahasiswa di kelas ini berstatus AFK (Merah). Centang "Tampilkan juga Mahasiswa AFK / Merah" untuk menampilkannya.'
                  : 'Pilih kelas yang memiliki mahasiswa untuk mengisi absensi.'}
              </div>
            ) : visibleRoster.length === 0 ? (
              <div className="p-12 text-center text-sm text-[#6F7B68]">
                Tidak ada mahasiswa yang sesuai dengan filter atau pencarian.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#D5E4B6] bg-[#F0F8DF]/70 text-xs font-semibold text-[#6F7B68]">
                      <th className="py-3.5 px-5">NIM</th>
                      <th className="py-3.5 px-5">Nama Mahasiswa</th>
                      <th className="py-3.5 px-5">Status Mahasiswa</th>
                      <th className="py-3.5 px-5">Tercatat Sebelumnya</th>
                      <th className="py-3.5 px-5">Status Kehadiran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5E4B6]/70 text-sm">
                    {visibleRoster.map((s) => {
                      const val = statuses[s.student_id] || 'hadir';
                      return (
                        <tr key={s.student_id} className="hover:bg-[#F0F8DF]/50 transition-colors">
                          <td className="py-3.5 px-5 text-xs font-semibold text-[#6F7B68] tabular-nums">
                            {s.nim}
                          </td>
                          <td className="py-3.5 px-5 font-display font-bold text-[#20251D]">
                            {s.full_name}
                          </td>
                          <td className="py-3.5 px-5">
                            <StudentStatusIndicator
                              status={(s.student_status as StudentStatus) || 'netral'}
                            />
                          </td>
                          <td className="py-3.5 px-5 text-xs text-[#6F7B68]">
                            {s.attendance_status
                              ? `${s.attendance_status.toUpperCase()} (${s.source === 'luring' ? 'Absensi Luring' : s.source})`
                              : 'Belum dicatat'}
                          </td>
                          <td className="py-3.5 px-5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(['hadir', 'izin', 'sakit', 'alpha'] as AttendanceStatus[]).map(
                                (st) => {
                                  const active = val === st;
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() =>
                                        setStatuses((prev) => ({ ...prev, [s.student_id]: st }))
                                      }
                                      className={`font-display px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-colors capitalize cursor-pointer ${
                                        active
                                          ? st === 'hadir'
                                            ? 'bg-[#3E7B27] text-white border-[#3E7B27]'
                                            : st === 'alpha'
                                              ? 'bg-[#D13447] text-white border-[#D13447]'
                                              : 'bg-[#C27C0A] text-white border-[#C27C0A]'
                                          : 'bg-white text-[#4E5849] border-[#D5E4B6] hover:border-[#B5D45D] hover:text-[#20251D]'
                                      }`}
                                    >
                                      {st}
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <Card>
          <AttendanceExcelImportPanel
            onToast={onToast}
            resetNonce={resetNonce}
            onRequestReset={() => setResetModalOpen(true)}
            onImportComplete={() => {
              loadAttendance();
              loadOfflineSessions();
            }}
          />
        </Card>
      )}

      {/* Create / Edit Offline Attendance Modal */}
      <Modal
        open={sessionModalOpen}
        title={editingSession ? 'Edit Jadwal Absensi Luring' : 'Jadwalkan Absensi Luring'}
        subtitle="Mahasiswa di kelas target dapat langsung masuk ke menu Absensi dan menekan tombol Hadir."
        onClose={() => setSessionModalOpen(false)}
        onSubmit={handleSaveOfflineSession}
        maxWidthClass="max-w-xl"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setSessionModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={sessionSubmitting}>
              {sessionSubmitting
                ? 'Menyimpan...'
                : editingSession
                  ? 'Simpan Jadwal'
                  : 'Publikasikan Jadwal'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
              Judul Pertemuan / Sesi
            </label>
            <Input
              type="text"
              required
              autoFocus
              value={sessionForm.title}
              onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
              placeholder="Contoh: Kuliah Luring Pertemuan 4"
            />
          </div>

          <div className="grid grid-cols-1 tablet:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">Tanggal</label>
              <Input
                type="date"
                required
                value={sessionForm.attendance_date}
                onChange={(e) =>
                  setSessionForm({ ...sessionForm, attendance_date: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Pertemuan Ke-
              </label>
              <Input
                type="number"
                min={1}
                required
                value={sessionForm.meeting_number}
                onChange={(e) =>
                  setSessionForm({
                    ...sessionForm,
                    meeting_number: Math.max(1, Number(e.target.value)),
                  })
                }
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 tablet:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Jam Mulai (WIB)
              </label>
              <Input
                type="time"
                required
                value={sessionForm.start_time}
                onChange={(e) => setSessionForm({ ...sessionForm, start_time: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
                Jam Selesai (WIB)
              </label>
              <Input
                type="time"
                required
                value={sessionForm.end_time}
                onChange={(e) => setSessionForm({ ...sessionForm, end_time: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
              Lokasi / Ruangan (Opsional)
            </label>
            <Input
              type="text"
              value={sessionForm.location}
              onChange={(e) => setSessionForm({ ...sessionForm, location: e.target.value })}
              placeholder="Contoh: Kampus Utama / Ruang Lab 1"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E5849] mb-2">
              Target Kelas
            </label>
            <div className="grid grid-cols-2 gap-2 mb-3">
              <button
                type="button"
                onClick={() => setSessionForm({ ...sessionForm, target_all_classes: true })}
                className={`px-3.5 py-2.5 rounded-[14px] text-xs font-semibold border transition-colors cursor-pointer ${
                  sessionForm.target_all_classes
                    ? 'bg-[#171A17] text-[#B5D45D] border-[#171A17]'
                    : 'bg-white text-[#4E5849] border-[#D5E4B6] hover:border-[#B5D45D]'
                }`}
              >
                Semua Kelas (Seluruh Prodi)
              </button>
              <button
                type="button"
                onClick={() => setSessionForm({ ...sessionForm, target_all_classes: false })}
                className={`px-3.5 py-2.5 rounded-[14px] text-xs font-semibold border transition-colors cursor-pointer ${
                  !sessionForm.target_all_classes
                    ? 'bg-[#171A17] text-[#B5D45D] border-[#171A17]'
                    : 'bg-white text-[#4E5849] border-[#D5E4B6] hover:border-[#B5D45D]'
                }`}
              >
                Pilih Kelas Tertentu
              </button>
            </div>

            {sessionForm.target_all_classes ? (
              <div className="p-3 rounded-[14px] bg-[#F0F8DF] border border-[#D5E4B6] text-xs text-[#4E5849]">
                Berlaku otomatis untuk seluruh mahasiswa di semua kelas dan program studi.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto border border-[#D5E4B6] rounded-[16px] p-3 space-y-2 bg-[#F0F8DF]/50">
                {classes.map((c) => {
                  const checked = sessionForm.class_ids.includes(c.id);
                  return (
                    <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSessionForm((s) => ({
                            ...s,
                            class_ids: checked
                              ? s.class_ids.filter((id) => id !== c.id)
                              : [...s.class_ids, c.id],
                          }));
                        }}
                        className="accent-[#3E7B27]"
                      />
                      <span className="font-medium text-[#20251D]">
                        {c.name}{' '}
                        {c.study_program_name && (
                          <span className="text-xs text-[#6F7B68]">({c.study_program_name})</span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E5849] mb-1.5">
              Catatan / Instruksi (Opsional)
            </label>
            <Textarea
              rows={2}
              value={sessionForm.notes}
              onChange={(e) => setSessionForm({ ...sessionForm, notes: e.target.value })}
              placeholder="Contoh: Silakan klik Hadir setelah tiba di ruang kelas."
            />
          </div>
        </div>
      </Modal>

      {/* Attendees List Modal */}
      <Modal
        open={attendeesModal.open}
        title={`Daftar Kehadiran · ${attendeesModal.session?.title ?? ''}`}
        subtitle={
          attendeesModal.session
            ? `Pertemuan ${attendeesModal.session.meeting_number} · ${attendeesModal.session.attendance_date}`
            : ''
        }
        onClose={() =>
          setAttendeesModal({ open: false, session: null, attendees: [], loading: false, search: '' })
        }
        maxWidthClass="max-w-2xl"
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setAttendeesModal({
                open: false,
                session: null,
                attendees: [],
                loading: false,
                search: '',
              })
            }
          >
            Tutup
          </Button>
        }
      >
        <div className="space-y-4">
          <SearchBar
            value={attendeesModal.search}
            onChange={(val) => setAttendeesModal((prev) => ({ ...prev, search: val }))}
            placeholder="Cari nama, NIM, atau kelas..."
          />

          {attendeesModal.loading ? (
            <TableSkeleton rows={4} />
          ) : filteredAttendees.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6F7B68]">
              Belum ada mahasiswa yang melakukan absensi pada jadwal ini.
            </div>
          ) : (
            <div className="border border-[#D5E4B6] rounded-[16px] overflow-hidden divide-y divide-[#D5E4B6]/70">
              {filteredAttendees.map((a) => (
                <div
                  key={a.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm bg-white"
                >
                  <div className="min-w-0">
                    <div className="font-display font-bold text-[#20251D]">{a.full_name}</div>
                    <div className="text-xs text-[#6F7B68] tabular-nums">
                      {a.nim} · {a.class_name} ({a.study_program_name})
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-[#6F7B68] capitalize">
                      {a.source === 'luring' ? 'Absensi Luring' : a.source}
                    </span>
                    <AttendanceStatusIndicator status={a.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Jadwal Absensi Luring"
        description={`Yakin ingin menghapus jadwal "${deleteTarget?.title}"? Catatan kehadiran mahasiswa yang sudah tersimpan tetap aman.`}
        confirmLabel="Hapus"
        loading={sessionSubmitting}
        onConfirm={handleDeleteOfflineSession}
        onCancel={() => setDeleteTarget(null)}
      />

      <ResetAttendanceModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onToast={onToast}
        onResetSuccess={() => {
          loadAttendance();
          loadOfflineSessions();
          setResetNonce((n) => n + 1);
        }}
      />
    </div>
  );
}
