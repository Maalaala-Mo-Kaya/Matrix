// Typed client for the Configuration API (/api/config/*). Rows are snake_case,
// as the FastAPI backend sends them. Row types live in ./types.
import type { CheckedRow, Flag } from './types/bulk.ts'
import type { ConfigResource } from './types/config.ts'
import type { PlacementSummary } from './types/tesda.ts'
import type {
  BlockRow,
  CourseRow,
  CurriculumRow,
  CurriculumVersionRow,
  Day,
  DepartmentRow,
  EmploymentTypeRow,
  FacultyRow,
  NamedRow,
  ProgramRow,
  RoomPriorityRuleRow,
  RoomRow,
  SemesterTypeRow,
  SubjectRow,
  TeacherPriorityRow,
  TermRow,
  TesdaBatchRow,
  TimeShiftRow,
  TimeWindow,
  UnitRuleRow,
} from './types/school.ts'
import { api } from './client'

/** A prospectus photo read by the server: staging rows plus what the page header says. */
export interface ProspectusReading {
  rows: Record<string, string>[]
  header: { course_text: string; effective_year: number | null; course_matches: boolean | null }
  seconds: number
}

export type { PlacementSummary }
export type {
  BlockRow,
  CheckedRow,
  ConfigResource,
  CourseRow,
  CurriculumRow,
  CurriculumVersionRow,
  Day,
  DepartmentRow,
  EmploymentTypeRow,
  FacultyRow,
  Flag,
  NamedRow,
  ProgramRow,
  RoomPriorityRuleRow,
  RoomRow,
  SemesterTypeRow,
  SubjectRow,
  TeacherPriorityRow,
  TermRow,
  TesdaBatchRow,
  TimeShiftRow,
  TimeWindow,
  UnitRuleRow,
}

export const DAY_LIST: readonly Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export interface Lookups {
  semester_types: SemesterTypeRow[]
  departments: DepartmentRow[]
  programs: ProgramRow[]
  courses: CourseRow[]
  time_shifts: TimeShiftRow[]
  buildings: NamedRow[]
  room_types: NamedRow[]
  rooms: RoomRow[]
  employment_types: EmploymentTypeRow[]
  subjects: Pick<SubjectRow, 'id' | 'code' | 'title' | 'is_active' | 'lecture_units' | 'lab_units'>[]
  faculties: Pick<FacultyRow, 'id' | 'name' | 'department_id' | 'is_active'>[]
  unit_rules: UnitRuleRow[]
  workspace_term: TermRow | null
}

export interface BulkCheckResult {
  rows: CheckedRow[]
  can_save: boolean
}

type Body = Record<string, unknown>

export const configApi = {
  list: async <T>(resource: ConfigResource) => ((await api.config('GET', resource)) as { rows: T[] }).rows,
  /** `restored` is true when the item existed as inactive or deleted and that row came back. */
  createResult: async <T>(resource: ConfigResource, body: Body) =>
    (await api.config('POST', resource, body)) as { row: T; restored?: boolean },
  create: async <T>(resource: ConfigResource, body: Body) => ((await api.config('POST', resource, body)) as { row: T }).row,
  update: async <T>(resource: ConfigResource, id: string, body: Body) =>
    ((await api.config('PUT', `${resource}/${encodeURIComponent(id)}`, body)) as { row: T }).row,
  remove: async (resource: ConfigResource, id: string) => {
    await api.config('DELETE', `${resource}/${encodeURIComponent(id)}`)
  },
  setActive: async <T>(resource: ConfigResource, id: string, active: boolean) =>
    ((await api.config('POST', `${resource}/${encodeURIComponent(id)}/active`, { active })) as { row: T }).row,
  usage: async (resource: ConfigResource, id: string) =>
    ((await api.config('GET', `${resource}/${encodeURIComponent(id)}/usage`)) as { usage: Record<string, number> }).usage,

  lookups: async () => (await api.config('GET', 'lookups')) as Lookups,
  createSeveralBlocks: async (body: Body) => ((await api.config('POST', 'blocks/bulk', body)) as { rows: BlockRow[] }).rows,
  updateProgram: async (id: string, body: Body) => ((await api.config('PUT', `programs/${id}`, body)) as { row: ProgramRow }).row,
  unitRules: async () => ((await api.config('GET', 'unit-rules')) as { rows: UnitRuleRow[] }).rows,
  saveUnitRules: async (lecture: number, lab: number) =>
    ((await api.config('PUT', 'unit-rules', { lecture, lab })) as { rows: UnitRuleRow[] }).rows,
  teacherPriority: async (subjectId: string) =>
    ((await api.config('GET', `subjects/${subjectId}/priority`)) as { rows: TeacherPriorityRow[] }).rows,
  saveTeacherPriority: async (subjectId: string, facultyIds: string[]) =>
    ((await api.config('PUT', `subjects/${subjectId}/priority`, { faculty_ids: facultyIds })) as { rows: TeacherPriorityRow[] }).rows,
  createRoomType: async (name: string) => ((await api.config('POST', 'room-types', { name })) as { row: NamedRow }).row,
  createPriorityRules: async (body: Body) =>
    ((await api.config('POST', 'room-priority-rules/bulk', body)) as { rows: RoomPriorityRuleRow[] }).rows,
  /** Saves a TESDA batch; the response says what TESDA Placement did (flowchart 21). */
  saveTesdaBatch: async (id: string | null, body: Body) => {
    const result = (await api.config(id ? 'PUT' : 'POST', id ? `tesda-batches/${encodeURIComponent(id)}` : 'tesda-batches', body)) as {
      row: TesdaBatchRow
      placement?: PlacementSummary[]
    }
    return { row: result.row, placement: result.placement?.[0] ?? null }
  },
  departFaculty: async (id: string, option: 'A' | 'B') =>
    (await api.config('POST', `faculties/${id}/depart`, { option })) as { vacated: number; regenerate: boolean },
  curriculum: async (courseId: string) =>
    (await api.config('GET', `courses/${courseId}/curriculum`)) as { versions: CurriculumVersionRow[]; rows: CurriculumRow[] },
  bulkCheck: async (kind: 'curriculum' | 'faculty', body: Body) => (await api.config('POST', `bulk/${kind}/check`, body)) as BulkCheckResult,
  /** Reads a prospectus photo into curriculum rows for staging (nothing is saved). */
  readProspectus: async (courseId: string, file: File, signal?: AbortSignal) => {
    const form = new FormData()
    form.append('course_id', courseId)
    form.append('file', file)
    return (await api.config('POST', 'bulk/curriculum/ocr', form, signal)) as ProspectusReading
  },
  bulkImport: async (kind: 'curriculum' | 'faculty', body: Body) =>
    (await api.config('POST', `bulk/${kind}/import`, body)) as { ok: true; summary: Record<string, number | string> },
}
