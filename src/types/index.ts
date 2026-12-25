export type UserRole = 'admin' | 'student';
export type StudentStatus = 'hijau' | 'netral' | 'merah';
export type AttendanceStatus = 'hadir' | 'izin' | 'sakit' | 'alpha';
export type SubmissionStatus = 'not_submitted' | 'submitted' | 'late' | 'graded' | 'revision';
export type MaterialProgressStatus = 'not_started' | 'in_progress' | 'completed';

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  email: string | null;
  role: UserRole;
  avatar_url: string | null;
  student?: StudentProfile | null;
}

export interface StudentProfile {
  id: string;
  profile_id: string;
  nim: string;
  full_name: string;
  study_program_id: string;
  study_program_name?: string;
  study_program_code?: string;
  class_id: string;
  class_name?: string;
  status: StudentStatus;
  total_points: number;
  total_exp: number;
  current_level: number;
  current_streak?: number;
  best_streak?: number;
  total_login_days?: number;
  last_login_date?: string | null;
  created_at: string;
}

export interface StudyProgram {
  id: string;
  code: string;
  name: string;
  description: string;
  class_count?: number;
  student_count?: number;
  created_at: string;
}

export interface ClassGroup {
  id: string;
  study_program_id: string;
  study_program_name?: string;
  study_program_code?: string;
  name: string;
  academic_year: string;
  description: string;
  student_count?: number;
  created_at: string;
}

export interface AssignmentTarget {
  class_id: string;
  class_name?: string;
  study_program_id: string;
  study_program_name?: string;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  instructions: string;
  attachment_url: string | null;
  attachment_name: string | null;
  deadline: string;
  max_points: number;
  created_at: string;
  targets: AssignmentTarget[];
  submission_count?: number;
  graded_count?: number;
  my_submission?: Submission | null;
}

export interface Submission {
  id: string;
  assignment_id: string;
  assignment_title?: string;
  student_id: string;
  student_name?: string;
  student_nim?: string;
  class_name?: string;
  file_url: string | null;
  file_name: string | null;
  drive_link: string | null;
  answer_text: string;
  status: 'submitted' | 'late' | 'graded' | 'revision';
  score: number | null;
  awarded_points: number;
  admin_notes: string;
  submitted_at: string;
  graded_at: string | null;
}

export interface Material {
  id: string;
  title: string;
  description: string;
  topic: string;
  drive_url: string;
  order_index: number;
  published_at: string;
  is_published: boolean;
  targets: AssignmentTarget[];
  my_status?: MaterialProgressStatus;
  completed_count?: number;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  student_name?: string;
  nim?: string;
  class_id: string;
  class_name?: string;
  attendance_date: string;
  meeting_number: number;
  status: AttendanceStatus;
  source: 'manual' | 'excel' | 'luring';
  created_at: string;
}

export type OfflineSessionRuntimeStatus = 'open' | 'upcoming' | 'ended' | 'closed';

export interface OfflineAttendanceSession {
  id: string;
  title: string;
  location: string;
  notes: string;
  attendance_date: string;
  meeting_number: number;
  start_at: string;
  end_at: string;
  target_all_classes: boolean;
  is_active: boolean;
  runtime_status: OfflineSessionRuntimeStatus;
  targets?: Array<{
    class_id: string;
    class_name?: string;
    study_program_id: string;
    study_program_name?: string;
  }>;
  checked_in_count?: number;
  luring_count?: number;
  target_student_count?: number;
  has_checked_in?: boolean;
  attendance_status?: AttendanceStatus | null;
  attendance_source?: 'manual' | 'excel' | 'luring' | null;
  checked_in_at?: string | null;
  created_at: string;
}

export interface PointTransaction {
  id: string;
  student_id: string;
  student_name?: string;
  nim?: string;
  class_name?: string;
  amount: number;
  source: 'assignment' | 'attendance' | 'question' | 'critical_question' | 'discussion' | 'bonus' | 'adjustment';
  description: string;
  admin_name?: string;
  created_at: string;
}

export interface ExpTransaction {
  id: string;
  student_id: string;
  amount: number;
  source: string;
  description: string;
  created_at: string;
}

export interface Achievement {
  id: string;
  code: string;
  title: string;
  description: string;
  streak_required: number;
  exp_reward: number;
  badge_icon: string;
  unlocked?: boolean;
  unlocked_at?: string | null;
}

export interface LevelThreshold {
  level: number;
  min_exp: number;
  title: string;
}

export interface SystemSettings {
  points: {
    hadir: number;
    izin: number;
    sakit: number;
    alpha: number;
    question: number;
    critical_question: number;
    discussion: number;
  };
  exp: {
    daily_login: number;
    weekly_streak_7: number;
    monthly_streak_30: number;
  };
  levels: LevelThreshold[];
}

export interface NotificationItem {
  id: string;
  recipient_profile_id: string;
  title: string;
  message: string;
  category: string;
  is_read: boolean;
  created_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  student_id: string;
  nim?: string;
  full_name: string;
  class_id: string;
  class_name: string;
  study_program_id: string;
  study_program_name: string;
  status: StudentStatus;
  period_points: number;
  total_points: number;
  total_exp: number;
  current_level: number;
  current_streak: number;
}

export interface ClassMatrixAssignment {
  id: string;
  number: number;
  label: string;
  title: string;
  deadline: string;
  max_points: number;
  created_at: string;
}

export interface ClassMatrixStudent {
  id: string;
  nim: string;
  full_name: string;
  status: StudentStatus;
}

export interface ClassMatrixSubmission {
  submission_id: string;
  assignment_id: string;
  student_id: string;
  status: 'submitted' | 'late' | 'graded' | 'revision';
  score: number | null;
  awarded_points: number;
  admin_notes: string;
  answer_text: string;
  file_url: string | null;
  file_name: string | null;
  drive_link: string | null;
  submitted_at: string;
}

export interface ClassAssignmentMatrixResponse {
  classes: Array<{
    id: string;
    name: string;
    study_program_id: string;
    study_program_name: string;
    study_program_code: string;
  }>;
  selectedClass: {
    id: string;
    name: string;
    study_program_id: string;
    study_program_name: string;
    study_program_code: string;
  } | null;
  assignments: ClassMatrixAssignment[];
  students: ClassMatrixStudent[];
  submissions: ClassMatrixSubmission[];
}

export interface WrappedHonorItem {
  id: string;
  title: string;
  description: string;
  metric: string;
}

export type WrappedTitleId =
  | 'kilat_deadline'
  | 'arsitek_pengetahuan'
  | 'benteng_pantang_runtuh'
  | 'penjaga_konsistensi'
  | 'penggerak_kolaborasi'
  | 'ksatria_detik_terakhir'
  | 'penjelajah_bertumbuh';

export type AdminWrappedTitleId =
  | 'arsitek_kelas'
  | 'penilai_berdedikasi'
  | 'penggerak_semangat'
  | 'penjaga_ritme'
  | 'nakhoda_pembelajaran';

export type AnyWrappedTitleId = WrappedTitleId | AdminWrappedTitleId;

export interface WrappedSemesterTitle {
  id: AnyWrappedTitleId;
  name: string;
  familiarName: string;
  familiarMeaning: string;
  stampTopText: string;
  stampBottomText: string;
  reasonText: string;
  encouragement: string;
  standoutScore: number;
  highlightMetric: string;
}

export interface WrappedSnapshotData {
  editionTitle: string;
  periodLabel: string;
  adminMessage: string;
  publishedByName: string;
  publishedAt: string;
  student: {
    id: string;
    nim: string;
    fullName: string;
    className: string;
    studyProgramName: string;
    status: string;
  };
  attendance: {
    hadir: number;
    izin: number;
    sakit: number;
    alpha: number;
    total: number;
    rate: number;
    bestMeetingStreak: number;
    headline: string;
    message: string;
  };
  assignments: {
    totalAssigned: number;
    submitted: number;
    onTime: number;
    graded: number;
    completionRate: number;
    avgScore: number | null;
    bestScore: number | null;
    bestAssignmentTitle: string | null;
    headline: string;
    message: string;
  };
  points: {
    totalPoints: number;
    fromAttendance: number;
    fromAssignments: number;
    fromActivity: number;
    fromBonus: number;
    topSourceLabel: string;
    classRank: number;
    classTotal: number;
    programRank: number;
    programTotal: number;
    everTop5?: boolean;
    bestRankEver?: number | null;
    bestRankTotal?: number | null;
    bestRankScopeLabel?: string | null;
    bestRankDate?: string | null;
    bestRankIsCurrent?: boolean;
    headline: string;
    message: string;
  };
  growth: {
    totalExp: number;
    currentLevel: number;
    levelTitle: string;
    currentStreak: number;
    bestStreak: number;
    totalLoginDays: number;
    achievementsCount: number;
    achievements: string[];
    materialsCompleted: number;
    materialsTotal: number;
    materialsPercent: number;
    headline: string;
    message: string;
  };
  honors: WrappedHonorItem[];
  closingQuote: string;
  personalPrayer?: string;
  semesterTitle?: WrappedSemesterTitle;
}

export interface WrappedEditionSummary {
  id: string;
  title: string;
  period_label: string;
  admin_message: string;
  scope_type: 'all' | 'study_program' | 'class';
  scope_target_id: string | null;
  scope_label: string;
  student_count: number;
  opened_count: number;
  is_active: boolean;
  published_by_name: string;
  published_at: string;
}

export interface AdminWrappedSnapshotData {
  editionTitle: string;
  periodLabel: string;
  generatedAt: string;
  admin: {
    id: string;
    fullName: string;
    username: string;
  };
  overview: {
    totalPrograms: number;
    totalClasses: number;
    totalStudents: number;
    statusHijau: number;
    statusNetral: number;
    statusMerah: number;
    headline: string;
    message: string;
  };
  attendance: {
    totalRecords: number;
    hadir: number;
    izin: number;
    sakit: number;
    alpha: number;
    rate: number;
    meetingsRecorded: number;
    offlineSessionsCount: number;
    topClassName: string | null;
    topClassRate: number | null;
    headline: string;
    message: string;
  };
  assignments: {
    totalAssignments: number;
    totalSubmissions: number;
    gradedSubmissions: number;
    gradingRate: number;
    avgScore: number | null;
    popularAssignmentTitle: string | null;
    popularAssignmentCount: number;
    headline: string;
    message: string;
  };
  engagement: {
    totalPointsAwarded: number;
    pointsFromAttendance: number;
    pointsFromAssignments: number;
    pointsFromActivity: number;
    pointsFromBonus: number;
    totalMaterials: number;
    materialsCompleted: number;
    topStudentName: string | null;
    topStudentClass: string | null;
    topStudentPoints: number;
    headline: string;
    message: string;
  };
  operations: {
    totalLoginDays: number;
    bestStudentStreak: number;
    bestStreakStudentName: string | null;
    excelImportsCount: number;
    wrappedEditionsPublished: number;
    wrappedTotalOpened: number;
    auditActionsCount: number;
    headline: string;
    message: string;
  };
  honors: WrappedHonorItem[];
  closingQuote: string;
  semesterTitle: WrappedSemesterTitle;
}
