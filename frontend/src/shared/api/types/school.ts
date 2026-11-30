// Pure types (no runtime code): shared by the frontend client and mock-server.

export interface SemesterTypeRow {
  id: string
  name: string
  code: string
  sort_order: number
  /** "Other Words" a prospectus uses for this semester (comma-separated), read by bulk upload. */
  aliases: string
  is_active: boolean
}

export interface TimeShiftRow {
  id: string
  name: string
  /** "HH:MM" */
  start_time: string
  end_time: string
}

export interface RoomPriorityRuleRow {
  id: string
  room_id: string
  department_id: string
  day: Day
  start_time: string
  end_time: string
}

export type Day = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat'
export const DAYS: readonly Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export interface UnitRuleRow {
  unit_type: 'lecture' | 'lab'
  hours_per_unit: number
}

export interface CurriculumVersionRow {
  id: string
  course_id: string
  /** Start year of the effective school year, for example 2024 for SY 2024-2025. */
  effective_year: number
}

export interface TeacherPriorityRow {
  subject_id: string
  faculty_id: string
  /** 1 = highest priority. */
  rank: number
}

export interface TesdaBatchRow {
  id: string
  term_id: string
  course_id: string
  year_level: number
  /** "YYYY-MM-DD", or null while dates are pending. */
  start_date: string | null
  end_date: string | null
}

export interface TimeWindow {
  day: Day
  start: string
  end: string
}

export interface TermRow {
  id: string
  /** For example "2025-2026". */
  academic_year: string
  semester_type_id: string
  is_archived: boolean
  /** Set by Finalize on Problem Reports (step 4.8); cleared when the schedule changes. */
  finalized_at?: string | null
}

export interface NamedRow {
  id: string
  name: string
}

export interface DepartmentRow extends NamedRow {
  is_active: boolean
}

export interface ProgramRow extends NamedRow {
  min_year: number
  max_year: number
}

export interface CourseRow {
  id: string
  code: string
  name: string
  department_id: string
  program_id: string
  is_active: boolean
}

export interface BlockRow {
  id: string
  course_id: string
  year_level: number
  semester_type_id: string
  letter: string
  name: string
  /** null = not configured yet (no headcount). */
  headcount: number | null
  merge_eligible: boolean
  /** A named shift, or null when custom times are used. */
  time_shift_id: string | null
  custom_start: string | null
  custom_end: string | null
  is_active: boolean
}

export interface RoomRow {
  id: string
  building_id: string
  name: string
  room_type_id: string
  capacity: number
  is_active: boolean
}

export interface SubjectRow {
  id: string
  code: string
  title: string
  lecture_units: number
  lab_units: number
  /** true = taught in every semester type, including ones added later. */
  all_semesters: boolean
  semester_type_ids: string[]
  /** null = any room type. */
  lecture_room_type_id: string | null
  lab_room_type_id: string | null
  /** null = engine default (two sessions on paired days). */
  lecture_sessions: number | null
  lab_sessions: number | null
  department_id: string | null
  is_active: boolean
}

export interface CurriculumRow {
  id: string
  version_id: string
  course_id: string
  subject_id: string
  year_level: number
  semester_type_id: string
}

export interface EmploymentTypeRow extends NamedRow {
  min_units: number
  max_units: number
}

export interface FacultyRow {
  id: string
  name: string
  /** null when saved incomplete (for example by bulk upload). */
  department_id: string | null
  employment_type_id: string | null
  /** ['all'] or program ids, for example ['p-shs']. */
  levels_taught: string[]
  can_teach_all: boolean
  subject_ids: string[]
  time_windows: TimeWindow[]
  is_active: boolean
}

export type SessionType = 'lecture' | 'lab'

/** One class meeting: a block, subject and session type on one day (flowchart 20, 3.12). */
export interface ScheduleEntryRow {
  id: string
  term_id: string
  subject_id: string
  block_id: string
  room_id: string | null
  /** null after a faculty departure vacated the slot. */
  faculty_id: string | null
  session_type: SessionType
  day: Day
  start_time: string
  end_time: string
  /** Shared by the rows of a cross-course merged class. */
  merged_group_id: string | null
  /** True when the class sits in a TESDA-priority room and reserves a standby room. */
  is_borrowed: boolean
  standby_room_id: string | null
  /** Locked manual fix: kept by Re-Generate. */
  is_manual_override: boolean
  batch_id: string | null
  /** ISO timestamp of the run that made the slot. */
  created_at: string
}

export interface ScheduleExceptionRow {
  id: string
  term_id: string
  status: 'Open' | 'Resolved'
  reason: string
  subject_id: string | null
  block_id: string | null
  session_type?: SessionType | null
  /** Plain-language explanation for Problem Reports. */
  detail?: string
  created_at?: string
  /** The slot a Faculty Departure exception belongs to. */
  entry_id?: string | null
  resolved_at?: string | null
}

export interface SchoolData {
  /** Bumped when a table's shape changes; an older db.json then gets fresh school tables from the seed. */
  schema_version: number
  semester_types: SemesterTypeRow[]
  academic_terms: TermRow[]
  workspace: { term_id: string | null }
  departments: DepartmentRow[]
  programs: ProgramRow[]
  courses: CourseRow[]
  blocks: BlockRow[]
  time_shifts: TimeShiftRow[]
  buildings: NamedRow[]
  room_types: NamedRow[]
  rooms: RoomRow[]
  room_priority_rules: RoomPriorityRuleRow[]
  subjects: SubjectRow[]
  unit_rules: UnitRuleRow[]
  subject_teacher_priority: TeacherPriorityRow[]
  curriculum_versions: CurriculumVersionRow[]
  curriculum: CurriculumRow[]
  employment_types: EmploymentTypeRow[]
  faculties: FacultyRow[]
  tesda_batches: TesdaBatchRow[]
  schedule_entries: ScheduleEntryRow[]
  schedule_exceptions: ScheduleExceptionRow[]
}

export interface TermDto {
  id: string
  academicYear: string
  semesterTypeId: string
  semesterName: string
  semesterCode: string
  isArchived: boolean
  /** "AY 2025-2026 · 1st Semester" */
  label: string
}

export interface TermListDto {
  /** Newest first. */
  terms: TermDto[]
  workspaceTermId: string | null
}

export type KpiKey =
  | 'faculties'
  | 'buildings'
  | 'subjects'
  | 'rooms'
  | 'programs'
  | 'departments'
  | 'courses'
  | 'blocks'

export interface SetupCheckDto {
  key: 'term' | 'buildings' | 'rooms' | 'departments' | 'blocks' | 'subjects' | 'curriculum' | 'faculties'
  label: string
  ok: boolean
  /** Short status line, for example "12 active rooms" or "1 block has no headcount". */
  detail: string
  /** True for a warning that does not stop generation by itself. */
  warning: boolean
}

export interface DashboardSummaryDto {
  /** All records, as the flowchart's KPI cards count them (active and inactive). */
  counts: Record<KpiKey, number>
  /** Active counts, shown as a secondary line on the cards. */
  activeCounts: Record<KpiKey, number>
  blocksPerCourse: { courseId: string; code: string; name: string; programName: string; count: number }[]
  setup: SetupCheckDto[]
  schedule: {
    termId: string | null
    /** Slots generated for the workspace term. */
    slotCount: number
    openExceptions: number
  }
}

export type SelectTermResult =
  | { ok: true; next: SchoolData | null; archivedCount: number }
  | { ok: false; message: string }
