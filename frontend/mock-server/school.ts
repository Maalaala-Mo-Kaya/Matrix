// DEV ONLY: school data in the mock database, plus the pure rules the Dashboard
// Hub needs (flowchart pages 03 and 05). No Node imports: the Vite mock server
// and the in-browser mock (src/shared/api/mock) both use this module.

export interface SemesterTypeRow {
  id: string
  name: string
  code: string
  sort_order: number
  is_active: boolean
}

export interface TermRow {
  id: string
  /** For example "2025-2026". */
  academic_year: string
  semester_type_id: string
  is_archived: boolean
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
  is_active: boolean
}

export interface RoomRow {
  id: string
  building_id: string
  name: string
  room_type: string
  capacity: number
  is_active: boolean
}

export interface SubjectRow {
  id: string
  code: string
  title: string
  is_active: boolean
}

export interface CurriculumRow {
  id: string
  course_id: string
  subject_id: string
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
  is_active: boolean
}

export interface ScheduleEntryRow {
  id: string
  term_id: string
}

export interface ScheduleExceptionRow {
  id: string
  term_id: string
  status: 'Open' | 'Resolved'
}

export interface SchoolData {
  semester_types: SemesterTypeRow[]
  academic_terms: TermRow[]
  workspace: { term_id: string | null }
  departments: DepartmentRow[]
  programs: ProgramRow[]
  courses: CourseRow[]
  blocks: BlockRow[]
  buildings: NamedRow[]
  rooms: RoomRow[]
  subjects: SubjectRow[]
  curriculum: CurriculumRow[]
  employment_types: EmploymentTypeRow[]
  faculties: FacultyRow[]
  schedule_entries: ScheduleEntryRow[]
  schedule_exceptions: ScheduleExceptionRow[]
}

/** Every key of SchoolData; used to fill tables missing from an older db.json. */
export const SCHOOL_KEYS: readonly (keyof SchoolData)[] = [
  'semester_types',
  'academic_terms',
  'workspace',
  'departments',
  'programs',
  'courses',
  'blocks',
  'buildings',
  'rooms',
  'subjects',
  'curriculum',
  'employment_types',
  'faculties',
  'schedule_entries',
  'schedule_exceptions',
]

// ---------- API shapes (camelCase, as the frontend receives them) ----------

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

// ---------- Rules ----------

const startYear = (academicYear: string) => Number.parseInt(academicYear.slice(0, 4), 10) || 0

/** Sort key for "newer": academic year start, then the semester type's order in the year. */
function termRank(term: TermRow, types: SemesterTypeRow[]): number {
  const order = types.find((t) => t.id === term.semester_type_id)?.sort_order ?? 0
  return startYear(term.academic_year) * 100 + order
}

function toTermDto(term: TermRow, types: SemesterTypeRow[]): TermDto {
  const type = types.find((t) => t.id === term.semester_type_id)
  const semesterName = type?.name ?? 'Unknown semester'
  return {
    id: term.id,
    academicYear: term.academic_year,
    semesterTypeId: term.semester_type_id,
    semesterName,
    semesterCode: type?.code ?? '?',
    isArchived: term.is_archived,
    label: `AY ${term.academic_year} · ${semesterName}`,
  }
}

/** Flowchart 03, step 1.4: the term list, newest first; the workspace defaults to the newest term. */
export function listTerms(db: SchoolData): TermListDto {
  const sorted = [...db.academic_terms].sort(
    (a, b) => termRank(b, db.semester_types) - termRank(a, db.semester_types),
  )
  const workspace = sorted.some((t) => t.id === db.workspace.term_id) ? db.workspace.term_id : (sorted[0]?.id ?? null)
  return { terms: sorted.map((t) => toTermDto(t, db.semester_types)), workspaceTermId: workspace }
}

export type SelectTermResult =
  | { ok: true; next: SchoolData | null; archivedCount: number }
  | { ok: false; message: string }

/**
 * Flowchart 05, connector S: selecting a term in the global bar. A term newer
 * than the current workspace term archives every older term; any other term
 * just becomes the workspace (an archived one opens read-only).
 */
export function selectWorkspaceTerm(db: SchoolData, termId: string): SelectTermResult {
  const target = db.academic_terms.find((t) => t.id === termId)
  if (!target) return { ok: false, message: 'That term does not exist.' }

  const currentId = listTerms(db).workspaceTermId
  const current = db.academic_terms.find((t) => t.id === currentId)
  const rank = termRank(target, db.semester_types)
  const isNewer = !current || rank > termRank(current, db.semester_types)

  let archivedCount = 0
  const terms = db.academic_terms.map((t) => {
    if (isNewer && !t.is_archived && termRank(t, db.semester_types) < rank) {
      archivedCount += 1
      return { ...t, is_archived: true }
    }
    return t
  })

  if (currentId === termId && archivedCount === 0) return { ok: true, next: null, archivedCount }
  return { ok: true, next: { ...db, academic_terms: terms, workspace: { term_id: termId } }, archivedCount }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Flowchart 03 (KPI cards) plus the D3.3 prerequisite list for the workspace term. */
export function dashboardSummary(db: SchoolData): DashboardSummaryDto {
  const { workspaceTermId } = listTerms(db)
  const term = db.academic_terms.find((t) => t.id === workspaceTermId) ?? null

  const counts: Record<KpiKey, number> = {
    faculties: db.faculties.length,
    buildings: db.buildings.length,
    subjects: db.subjects.length,
    rooms: db.rooms.length,
    programs: db.programs.length,
    departments: db.departments.length,
    courses: db.courses.length,
    blocks: db.blocks.length,
  }
  const completeTeachers = db.faculties.filter((f) => f.is_active && f.department_id && f.employment_type_id)
  const activeCounts: Record<KpiKey, number> = {
    faculties: db.faculties.filter((f) => f.is_active).length,
    buildings: db.buildings.length,
    subjects: db.subjects.filter((s) => s.is_active).length,
    rooms: db.rooms.filter((r) => r.is_active).length,
    programs: db.programs.length,
    departments: db.departments.filter((d) => d.is_active).length,
    courses: db.courses.filter((c) => c.is_active).length,
    blocks: db.blocks.filter((b) => b.is_active).length,
  }

  const programName = (id: string) => db.programs.find((p) => p.id === id)?.name ?? ''
  const blocksPerCourse = db.courses
    .map((c) => ({
      courseId: c.id,
      code: c.code,
      name: c.name,
      programName: programName(c.program_id),
      count: db.blocks.filter((b) => b.course_id === c.id).length,
    }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))

  // Blocks of the workspace term's semester type, as the engine would take them.
  const termBlocks = db.blocks.filter(
    (b) => b.is_active && (!term || b.semester_type_id === term.semester_type_id),
  )
  const configured = termBlocks.filter((b) => b.headcount !== null && b.headcount > 0)
  const unconfigured = termBlocks.length - configured.length
  const coursesNeedingCurriculum = new Set(configured.map((b) => b.course_id))
  const withoutCurriculum = [...coursesNeedingCurriculum].filter(
    (cid) => !db.curriculum.some((row) => row.course_id === cid),
  )
  const incompleteTeachers = db.faculties.filter((f) => f.is_active && (!f.department_id || !f.employment_type_id))

  const setup: SetupCheckDto[] = [
    {
      key: 'term',
      label: 'Academic term',
      ok: term !== null,
      detail: term ? toTermDto(term, db.semester_types).label : 'No term yet',
      warning: false,
    },
    {
      key: 'buildings',
      label: 'Buildings',
      ok: db.buildings.length > 0,
      detail: plural(db.buildings.length, 'building'),
      warning: false,
    },
    {
      key: 'rooms',
      label: 'Active rooms',
      ok: activeCounts.rooms > 0,
      detail: plural(activeCounts.rooms, 'active room'),
      warning: false,
    },
    {
      key: 'departments',
      label: 'Departments',
      ok: activeCounts.departments > 0,
      detail: plural(activeCounts.departments, 'active department'),
      warning: false,
    },
    {
      key: 'blocks',
      label: 'Configured blocks',
      ok: configured.length > 0,
      detail:
        unconfigured > 0
          ? `${plural(configured.length, 'ready block')}, ${plural(unconfigured, 'block')} without a headcount`
          : plural(configured.length, 'ready block'),
      warning: configured.length > 0 && unconfigured > 0,
    },
    {
      key: 'subjects',
      label: 'Active subjects',
      ok: activeCounts.subjects > 0,
      detail: plural(activeCounts.subjects, 'active subject'),
      warning: false,
    },
    {
      key: 'curriculum',
      label: 'Curriculum',
      ok: db.curriculum.length > 0,
      detail:
        withoutCurriculum.length > 0
          ? `${plural(withoutCurriculum.length, 'course')} with blocks but no curriculum`
          : plural(db.curriculum.length, 'curriculum row'),
      warning: db.curriculum.length > 0 && withoutCurriculum.length > 0,
    },
    {
      key: 'faculties',
      label: 'Complete teachers',
      ok: completeTeachers.length > 0,
      detail:
        incompleteTeachers.length > 0
          ? `${plural(completeTeachers.length, 'ready teacher')}, ${incompleteTeachers.length} incomplete`
          : plural(completeTeachers.length, 'ready teacher'),
      warning: completeTeachers.length > 0 && incompleteTeachers.length > 0,
    },
  ]

  return {
    counts,
    activeCounts,
    blocksPerCourse,
    setup,
    schedule: {
      termId: term?.id ?? null,
      slotCount: term ? db.schedule_entries.filter((s) => s.term_id === term.id).length : 0,
      openExceptions: term
        ? db.schedule_exceptions.filter((e) => e.term_id === term.id && e.status === 'Open').length
        : 0,
    },
  }
}
