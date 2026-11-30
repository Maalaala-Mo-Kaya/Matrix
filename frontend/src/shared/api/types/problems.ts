// Pure types (no runtime code): shared by the frontend client and mock-server.
import type { Day, SessionType, TermDto } from './school.ts'

export type ProblemFix = 'auto' | 'manual' | 'setup'

export interface ProblemItemDto {
  id: string
  reason: string
  detail: string
  createdAt: string | null
  subjectId: string | null
  subjectCode: string | null
  subjectTitle: string | null
  sessionType: SessionType | null
  blockId: string | null
  blockName: string | null
  /** The vacated slot of a Faculty Departure problem. */
  entryId: string | null
  slot: { day: Day; start: string; end: string; roomName: string | null } | null
  /** auto = Auto-Fill can fill it; manual = resolve by hand; setup = fix the setup data and re-run. */
  fix: ProblemFix
}

export interface ProblemsViewDto {
  term: TermDto | null
  hasSchedule: boolean
  finalizedAt: string | null
  items: ProblemItemDto[]
  /** Slots with no teacher (vacated by departures). */
  unassignedSlots: number
}

export interface TeacherOptionDto {
  id: string
  name: string
  departmentName: string | null
  /** Active, complete, can teach the subject and the level. */
  qualified: boolean
  load: number
  maxUnits: number
}

export interface RoomOptionDto {
  id: string
  name: string
  capacity: number
  typeName: string
  /** Matches the subject's room type for this session (or the subject accepts any type). */
  typeMatches: boolean
}

export interface ResolveOptionsDto {
  kind: 'exception' | 'entry'
  targetId: string
  label: string
  subjectCode: string
  sessionType: SessionType
  headcount: number
  units: number
  /** Editing one meeting changes one day; placing a class may use several days. */
  multiDay: boolean
  defaults: { days: Day[]; start: string; end: string; roomId: string; facultyId: string }
  teachers: TeacherOptionDto[]
  rooms: RoomOptionDto[]
  /** Classes of other blocks with the same subject and session type (section merge). */
  joinable: { entryId: string; label: string }[]
}

export interface OverrideWarning {
  kind: 'clash' | 'capacity' | 'priority' | 'qualification' | 'units'
  message: string
}
