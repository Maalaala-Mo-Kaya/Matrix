// DEV ONLY: the Configuration API (flowchart pages 04–17A) over the school
// tables, as pure functions. Rows travel in snake_case, as the FastAPI backend
// will send them. No Node imports.

import {
  DAYS,
  listTerms,
  type BlockRow,
  type CourseRow,
  type Day,
  type FacultyRow,
  type RoomPriorityRuleRow,
  type RoomRow,
  type SchoolData,
  type SemesterTypeRow,
  type SubjectRow,
  type TermRow,
  type TesdaBatchRow,
  type TimeWindow,
} from './school.ts'

export type ConfigResource =
  | 'semester-types'
  | 'terms'
  | 'buildings'
  | 'tesda-batches'
  | 'time-shifts'
  | 'employment-types'
  | 'departments'
  | 'courses'
  | 'blocks'
  | 'subjects'
  | 'faculties'
  | 'rooms'
  | 'room-priority-rules'

export type ConfigResult<T = unknown> =
  | { ok: true; status: number; body: T; next: SchoolData | null }
  | { ok: false; status: number; message: string; field?: string; code?: string; extra?: Record<string, unknown> }

type Input = Record<string, unknown>
type Row = { id: string } & Record<string, unknown>

const fail = (status: number, message: string, field?: string): ConfigResult => ({ ok: false, status, message, field })
const done = <T>(body: T, next: SchoolData | null, status = 200): ConfigResult<T> => ({ ok: true, status, body, next })

// ---------- Small validators ----------

class FieldError extends Error {
  readonly field: string
  constructor(field: string, message: string) {
    super(message)
    this.field = field
  }
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

function text(input: Input, field: string, label: string, { max = 120, optional = false } = {}): string {
  const raw = input[field]
  const value = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
  if (!value) {
    if (optional) return ''
    throw new FieldError(field, `${label} is required.`)
  }
  if (value.length > max) throw new FieldError(field, `${label} must be at most ${max} characters.`)
  return value
}

function int(input: Input, field: string, label: string, { min = 0, max = 100000, optional = false } = {}): number | null {
  const raw = input[field]
  if (raw === null || raw === undefined || raw === '') {
    if (optional) return null
    throw new FieldError(field, `${label} is required.`)
  }
  const value = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isInteger(value)) throw new FieldError(field, `${label} must be a whole number.`)
  if (value < min || value > max) {
    throw new FieldError(field, max >= 100000 ? `${label} must be ${min} or more.` : `${label} must be between ${min} and ${max}.`)
  }
  return value
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
function time(input: Input, field: string, label: string, optional = false): string | null {
  const raw = input[field]
  if (raw === null || raw === undefined || raw === '') {
    if (optional) return null
    throw new FieldError(field, `${label} is required.`)
  }
  if (typeof raw !== 'string' || !TIME.test(raw)) throw new FieldError(field, `${label} must be a time (HH:MM).`)
  return raw
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
function date(input: Input, field: string, label: string): string | null {
  const raw = input[field]
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw !== 'string' || !DATE.test(raw) || Number.isNaN(Date.parse(raw))) {
    throw new FieldError(field, `${label} must be a date.`)
  }
  return raw
}

function ref<T extends { id: string }>(input: Input, field: string, label: string, rows: T[], optional = false): string | null {
  const raw = input[field]
  if (raw === null || raw === undefined || raw === '') {
    if (optional) return null
    throw new FieldError(field, `Choose a ${label.toLowerCase()}.`)
  }
  if (typeof raw !== 'string' || !rows.some((r) => r.id === raw)) throw new FieldError(field, `That ${label.toLowerCase()} does not exist.`)
  return raw
}

const bool = (input: Input, field: string) => input[field] === true

function idList(input: Input, field: string, valid: Set<string>, label: string): string[] {
  const raw = input[field]
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw) || !raw.every((v) => typeof v === 'string' && valid.has(v))) {
    throw new FieldError(field, `Some ${label} do not exist.`)
  }
  return [...new Set(raw as string[])]
}

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
function endAfterStart(start: string | null, end: string | null, field = 'end_time') {
  if (start && end && toMinutes(end) <= toMinutes(start)) throw new FieldError(field, 'The end time must be later than the start time.')
}

const unique = <T extends Row>(rows: T[], id: string | null, pick: (r: T) => string, value: string) =>
  rows.some((r) => r.id !== id && norm(pick(r)) === norm(value))

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// ---------- Usage (what refers to a record) ----------

/** Non-archived term ids: the active and future terms, where slots still matter. */
const liveTermIds = (db: SchoolData) => new Set(db.academic_terms.filter((t) => !t.is_archived).map((t) => t.id))

export function usageOf(resource: ConfigResource, id: string, db: SchoolData): Record<string, number> {
  const count = <T>(rows: T[], test: (r: T) => boolean) => rows.filter(test).length
  switch (resource) {
    case 'semester-types':
      return {
        terms: count(db.academic_terms, (t) => t.semester_type_id === id),
        blocks: count(db.blocks, (b) => b.semester_type_id === id),
        'curriculum rows': count(db.curriculum, (c) => c.semester_type_id === id),
        subjects: count(db.subjects, (s) => s.semester_type_ids.includes(id)),
      }
    case 'buildings':
      return { rooms: count(db.rooms, (r) => r.building_id === id) }
    case 'time-shifts':
      return { blocks: count(db.blocks, (b) => b.time_shift_id === id) }
    case 'employment-types':
      return { teachers: count(db.faculties, (f) => f.employment_type_id === id) }
    case 'departments':
      return {
        courses: count(db.courses, (c) => c.department_id === id),
        teachers: count(db.faculties, (f) => f.department_id === id),
        'room priority rules': count(db.room_priority_rules, (r) => r.department_id === id),
        subjects: count(db.subjects, (s) => s.department_id === id),
      }
    case 'courses':
      return {
        blocks: count(db.blocks, (b) => b.course_id === id),
        'curriculum rows': count(db.curriculum, (c) => c.course_id === id),
        'TESDA batches': count(db.tesda_batches, (b) => b.course_id === id),
      }
    case 'blocks':
      return { 'scheduled slots': count(db.schedule_entries, (s) => s.block_id === id) }
    case 'subjects':
      return { 'curriculum rows': count(db.curriculum, (c) => c.subject_id === id) }
    case 'faculties': {
      const live = liveTermIds(db)
      return { 'scheduled slots': count(db.schedule_entries, (s) => s.faculty_id === id && live.has(s.term_id)) }
    }
    case 'rooms':
      return {
        'scheduled slots': count(db.schedule_entries, (s) => s.room_id === id || s.standby_room_id === id),
        'priority rules': count(db.room_priority_rules, (r) => r.room_id === id),
      }
    case 'terms':
      return { 'scheduled slots': count(db.schedule_entries, (s) => s.term_id === id) }
    default:
      return {}
  }
}

const describeUsage = (usage: Record<string, number>) =>
  Object.entries(usage)
    .filter(([, n]) => n > 0)
    .map(([label, n]) => `${n} ${label}`)
    .join(', ')

// ---------- Resource definitions ----------

interface ResourceDef {
  table: keyof SchoolData
  prefix: string
  /** Delete is allowed (when unused). Otherwise only Deactivate. */
  deletable: boolean
  /** Has is_active. */
  deactivatable: boolean
  /** Builds the row to save from the input; `existing` is null on create. Throws FieldError. */
  build: (input: Input, db: SchoolData, existing: Row | null, newId: string) => Row
  /** Rows visible in the list (default: all). */
  scope?: (rows: Row[], db: SchoolData) => Row[]
  /** Extra guard before any write; returns a message to refuse. */
  guard?: (db: SchoolData, existing: Row | null) => string | null
}

const workspaceTerm = (db: SchoolData): TermRow | null => {
  const id = listTerms(db).workspaceTermId
  return db.academic_terms.find((t) => t.id === id) ?? null
}

const programOfCourse = (db: SchoolData, courseId: string) => {
  const course = db.courses.find((c) => c.id === courseId)
  return db.programs.find((p) => p.id === course?.program_id) ?? null
}

function checkYearLevel(db: SchoolData, courseId: string, yearLevel: number) {
  const program = programOfCourse(db, courseId)
  if (program && (yearLevel < program.min_year || yearLevel > program.max_year)) {
    throw new FieldError('year_level', `${program.name} year levels run from ${program.min_year} to ${program.max_year}.`)
  }
}

/** A, B … Z, AA, AB … ZZ (702 letters). */
export function blockLetter(index: number): string {
  if (index < 26) return String.fromCharCode(65 + index)
  const n = index - 26
  return String.fromCharCode(65 + Math.floor(n / 26)) + String.fromCharCode(65 + (n % 26))
}
const letterIndex = (letter: string) =>
  letter.length === 1 ? letter.charCodeAt(0) - 65 : 26 + (letter.charCodeAt(0) - 65) * 26 + (letter.charCodeAt(1) - 65)

function blockShift(input: Input, db: SchoolData) {
  const mode = input.shift_mode === 'custom' ? 'custom' : input.shift_mode === 'shift' ? 'shift' : 'none'
  if (mode === 'shift') {
    return { time_shift_id: ref(input, 'time_shift_id', 'Time shift', db.time_shifts), custom_start: null, custom_end: null }
  }
  if (mode === 'custom') {
    const start = time(input, 'custom_start', 'Start time')
    const end = time(input, 'custom_end', 'End time')
    endAfterStart(start, end, 'custom_end')
    return { time_shift_id: null, custom_start: start, custom_end: end }
  }
  return { time_shift_id: null, custom_start: null, custom_end: null }
}

function windows(input: Input): TimeWindow[] {
  const raw = input.time_windows
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new FieldError('time_windows', 'Preferred time windows are malformed.')
  const list = raw.map((w, i) => {
    const row = (typeof w === 'object' && w !== null ? w : {}) as Input
    const day = row.day
    if (!DAYS.includes(day as Day)) throw new FieldError('time_windows', `Window ${i + 1} needs a day.`)
    const start = time(row, 'start', `Window ${i + 1} start`) as string
    const end = time(row, 'end', `Window ${i + 1} end`) as string
    if (toMinutes(end) <= toMinutes(start)) throw new FieldError('time_windows', `Window ${i + 1}: the end must be later than the start.`)
    return { day: day as Day, start, end }
  })
  for (const a of list) {
    for (const b of list) {
      if (a !== b && a.day === b.day && toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end)) {
        throw new FieldError('time_windows', `Windows on ${a.day} overlap.`)
      }
    }
  }
  return list
}

const DEFS: Record<ConfigResource, ResourceDef> = {
  'semester-types': {
    table: 'semester_types',
    prefix: 'st',
    deletable: true,
    deactivatable: true,
    build(input, db, existing, id) {
      const rows = db.semester_types as unknown as Row[]
      const name = text(input, 'name', 'Semester name', { max: 40 })
      const order = int(input, 'sort_order', 'Order in the year', { min: 1, max: 99 }) as number
      const aliases = text(input, 'aliases', 'Other words', { max: 200, optional: true })
      if (unique(rows, existing?.id ?? null, (r) => String(r.name), name)) throw new FieldError('name', 'A semester type with this name already exists.')
      if (existing) return { ...existing, name, sort_order: order, aliases }
      const code = text(input, 'code', 'Semester code', { max: 3 }).toUpperCase()
      if (unique(rows, null, (r) => String(r.code), code)) throw new FieldError('code', 'A semester type with this code already exists.')
      return { id, name, code, sort_order: order, aliases, is_active: true } satisfies SemesterTypeRow
    },
  },

  terms: {
    table: 'academic_terms',
    prefix: 't',
    deletable: false,
    deactivatable: false,
    guard(db, existing) {
      if (!existing) return null
      if (existing.is_archived) return 'Archived terms are read-only.'
      if (db.schedule_entries.some((s) => s.term_id === existing.id)) return 'This term already has a generated schedule, so it can no longer be edited.'
      return null
    },
    build(input, db, existing, id) {
      const raw = text(input, 'academic_year', 'Academic year', { max: 9 })
      const m = /^(\d{4})-(\d{4})$/.exec(raw)
      if (!m || Number(m[2]) !== Number(m[1]) + 1) throw new FieldError('academic_year', 'Use the form 2025-2026 (consecutive years).')
      const typeId = ref(input, 'semester_type_id', 'Semester type', db.semester_types.filter((t) => t.is_active || t.id === existing?.semester_type_id)) as string
      if (db.academic_terms.some((t) => t.id !== existing?.id && t.academic_year === raw && t.semester_type_id === typeId)) {
        throw new FieldError('semester_type_id', 'A term with this academic year and semester already exists.')
      }
      return existing ? { ...existing, academic_year: raw, semester_type_id: typeId } : ({ id, academic_year: raw, semester_type_id: typeId, is_archived: false } satisfies TermRow)
    },
  },

  buildings: {
    table: 'buildings',
    prefix: 'bld',
    deletable: true,
    deactivatable: false,
    build(input, db, existing, id) {
      const name = text(input, 'name', 'Building name')
      if (unique(db.buildings as unknown as Row[], existing?.id ?? null, (r) => String(r.name), name)) throw new FieldError('name', 'A building with this name already exists.')
      return { ...(existing ?? { id }), name }
    },
  },

  'tesda-batches': {
    table: 'tesda_batches',
    prefix: 'tb',
    deletable: true,
    deactivatable: false,
    guard(db, existing) {
      if (db.academic_terms.length === 0) return 'Create a term first.'
      const term = existing ? db.academic_terms.find((t) => t.id === existing.term_id) : null
      return term?.is_archived ? 'Archived terms are read-only.' : null
    },
    build(input, db, existing, id) {
      // A batch belongs to one term (one semester): the term named in the request, or the workspace term.
      const term = existing
        ? (db.academic_terms.find((t) => t.id === existing.term_id) as TermRow)
        : (db.academic_terms.find((t) => t.id === (input.term_id ?? workspaceTerm(db)?.id)) ?? null)
      if (!term) throw new FieldError('term_id', 'Choose the term for this batch.')
      if (term.is_archived) throw new FieldError('term_id', 'Archived terms are read-only.')
      const start = date(input, 'start_date', 'Start date')
      const end = date(input, 'end_date', 'End date')
      if ((start === null) !== (end === null)) throw new FieldError(start ? 'end_date' : 'start_date', 'Fill in both dates, or leave both blank (dates pending).')
      if (start && end && end < start) throw new FieldError('end_date', 'The end date must be on or after the start date.')
      if (existing) return { ...existing, start_date: start, end_date: end }
      const tesdaCourses = db.courses.filter((c) => c.is_active && db.programs.find((p) => p.id === c.program_id)?.name === 'TESDA')
      const courseId = ref(input, 'course_id', 'TESDA course', tesdaCourses) as string
      const year = int(input, 'year_level', 'Year level', { min: 1, max: 20 }) as number
      checkYearLevel(db, courseId, year)
      if (db.tesda_batches.some((b) => b.term_id === term.id && b.course_id === courseId && b.year_level === year)) {
        throw new FieldError('year_level', 'This course and year level already has a batch this term.')
      }
      return { id, term_id: term.id, course_id: courseId, year_level: year, start_date: start, end_date: end } satisfies TesdaBatchRow
    },
  },

  'time-shifts': {
    table: 'time_shifts',
    prefix: 'sh',
    deletable: true,
    deactivatable: false,
    build(input, db, existing, id) {
      const name = text(input, 'name', 'Shift name', { max: 40 })
      const start = time(input, 'start_time', 'Start time') as string
      const end = time(input, 'end_time', 'End time') as string
      endAfterStart(start, end)
      if (unique(db.time_shifts as unknown as Row[], existing?.id ?? null, (r) => String(r.name), name)) throw new FieldError('name', 'A shift with this name already exists.')
      return { ...(existing ?? { id }), name, start_time: start, end_time: end }
    },
  },

  'employment-types': {
    table: 'employment_types',
    prefix: 'e',
    deletable: true,
    deactivatable: false,
    build(input, db, existing, id) {
      const name = text(input, 'name', 'Employment type', { max: 60 })
      const min = int(input, 'min_units', 'Minimum units', { min: 0, max: 99 }) as number
      const max = int(input, 'max_units', 'Maximum units', { min: 0, max: 99 }) as number
      if (min > max) throw new FieldError('max_units', 'Maximum units must be at least the minimum units.')
      if (unique(db.employment_types as unknown as Row[], existing?.id ?? null, (r) => String(r.name), name)) throw new FieldError('name', 'An employment type with this name already exists.')
      return { ...(existing ?? { id }), name, min_units: min, max_units: max }
    },
  },

  departments: {
    table: 'departments',
    prefix: 'd',
    deletable: true,
    deactivatable: true,
    build(input, db, existing, id) {
      const name = text(input, 'name', 'Department name')
      if (unique(db.departments as unknown as Row[], existing?.id ?? null, (r) => String(r.name), name)) throw new FieldError('name', 'A department with this name already exists.')
      return existing ? { ...existing, name } : { id, name, is_active: true }
    },
  },

  courses: {
    table: 'courses',
    prefix: 'c',
    deletable: false,
    deactivatable: true,
    build(input, db, existing, id) {
      const name = text(input, 'name', 'Course name')
      const departmentId = existing
        ? (existing.department_id as string)
        : (ref(input, 'department_id', 'Department', db.departments.filter((d) => d.is_active)) as string)
      const sameDept = db.courses.filter((c) => c.department_id === departmentId) as unknown as Row[]
      if (unique(sameDept, existing?.id ?? null, (r) => String(r.name), name)) throw new FieldError('name', 'This department already has a course with this name.')
      if (existing) return { ...existing, name }
      const code = text(input, 'code', 'Course code', { max: 10 }).toUpperCase()
      if (!/^[A-Z][A-Z0-9-]*$/.test(code)) throw new FieldError('code', 'Use letters and digits only, starting with a letter.')
      if (unique(db.courses as unknown as Row[], null, (r) => String(r.code), code)) throw new FieldError('code', 'Another course already uses this code.')
      const programId = ref(input, 'program_id', 'Program', db.programs) as string
      return { id, code, name, department_id: departmentId, program_id: programId, is_active: true } satisfies CourseRow
    },
  },

  blocks: {
    table: 'blocks',
    prefix: 'b',
    deletable: false,
    deactivatable: true,
    build(input, db, existing, id) {
      const headcount = int(input, 'headcount', 'Headcount', { min: 1, max: 1000, optional: true })
      const shift = blockShift(input, db)
      const merge = bool(input, 'merge_eligible')
      if (existing) return { ...existing, headcount, merge_eligible: merge, ...shift }
      const courseId = ref(input, 'course_id', 'Course', db.courses.filter((c) => c.is_active)) as string
      const year = int(input, 'year_level', 'Year level', { min: 1, max: 20 }) as number
      checkYearLevel(db, courseId, year)
      const typeId = ref(input, 'semester_type_id', 'Semester type', db.semester_types.filter((t) => t.is_active)) as string
      const letter = nextLetters(db, courseId, year, typeId, 1)[0]
      if (!letter) throw new FieldError('year_level', 'All 702 block letters (A–ZZ) are used for this year level.')
      const course = db.courses.find((c) => c.id === courseId) as CourseRow
      const type = db.semester_types.find((t) => t.id === typeId) as SemesterTypeRow
      return {
        id,
        course_id: courseId,
        year_level: year,
        semester_type_id: typeId,
        letter,
        name: `${course.code}${year}${type.code}${letter}`,
        headcount,
        merge_eligible: merge,
        ...shift,
        is_active: true,
      } satisfies BlockRow
    },
  },

  subjects: {
    table: 'subjects',
    prefix: 's',
    deletable: false,
    deactivatable: true,
    build(input, db, existing, id) {
      const code = text(input, 'code', 'Subject code', { max: 20 }).toUpperCase()
      const title = text(input, 'title', 'Descriptive title', { max: 160 })
      const rows = db.subjects as unknown as Row[]
      if (unique(rows, existing?.id ?? null, (r) => String(r.code).replace(/\s/g, ''), code.replace(/\s/g, ''))) throw new FieldError('code', 'Another subject already uses this code.')
      if (unique(rows, existing?.id ?? null, (r) => String(r.title), title)) throw new FieldError('title', 'This title already exists under another code. Change the code or the title.')
      const lec = int(input, 'lecture_units', 'Lecture units', { min: 0, max: 30 }) as number
      const lab = int(input, 'lab_units', 'Lab units', { min: 0, max: 30 }) as number
      if (lec === 0 && lab === 0) throw new FieldError('lab_units', 'Lecture and lab units cannot both be 0.')
      const all = bool(input, 'all_semesters')
      const types = idList(input, 'semester_type_ids', new Set(db.semester_types.map((t) => t.id)), 'semester types')
      if (!all && types.length === 0) throw new FieldError('semester_type_ids', 'Choose All semester types, or at least one.')
      const roomTypes = db.room_types
      return {
        ...(existing ?? { id, is_active: true }),
        code,
        title,
        lecture_units: lec,
        lab_units: lab,
        all_semesters: all,
        semester_type_ids: all ? [] : types,
        lecture_room_type_id: ref(input, 'lecture_room_type_id', 'Lecture room type', roomTypes, true),
        lab_room_type_id: ref(input, 'lab_room_type_id', 'Lab room type', roomTypes, true),
        lecture_sessions: int(input, 'lecture_sessions', 'Lecture sessions per week', { min: 1, max: 6, optional: true }),
        lab_sessions: int(input, 'lab_sessions', 'Lab sessions per week', { min: 1, max: 6, optional: true }),
        department_id: ref(input, 'department_id', 'Department', db.departments, true),
      } as SubjectRow & Row
    },
  },

  faculties: {
    table: 'faculties',
    prefix: 'f',
    deletable: false,
    deactivatable: true,
    build(input, db, existing, id) {
      const name = text(input, 'name', 'Teacher name')
      const departmentId = ref(input, 'department_id', 'Department', db.departments.filter((d) => d.is_active || d.id === existing?.department_id), true)
      const employmentId = ref(input, 'employment_type_id', 'Employment type', db.employment_types, true)
      const sameDept = db.faculties.filter((f) => f.department_id === departmentId) as unknown as Row[]
      if (departmentId && unique(sameDept, existing?.id ?? null, (r) => String(r.name), name)) {
        throw new FieldError('name', 'This department already has a teacher with this name.')
      }
      const levelsRaw = Array.isArray(input.levels_taught) ? (input.levels_taught as unknown[]) : ['all']
      const programIds = new Set(db.programs.map((p) => p.id))
      const levels = levelsRaw.includes('all') ? ['all'] : levelsRaw.filter((v): v is string => typeof v === 'string' && programIds.has(v))
      if (levels.length === 0) throw new FieldError('levels_taught', 'Choose All levels, or at least one program.')
      const canTeachAll = bool(input, 'can_teach_all')
      const subjects = canTeachAll ? [] : idList(input, 'subject_ids', new Set(db.subjects.map((s) => s.id)), 'subjects')
      return {
        ...(existing ?? { id, is_active: true }),
        name,
        department_id: departmentId,
        employment_type_id: employmentId,
        levels_taught: levels,
        can_teach_all: canTeachAll,
        subject_ids: subjects,
        time_windows: windows(input),
      } as FacultyRow & Row
    },
  },

  rooms: {
    table: 'rooms',
    prefix: 'r',
    deletable: false,
    deactivatable: true,
    build(input, db, existing, id) {
      const buildingId = ref(input, 'building_id', 'Building', db.buildings) as string
      const name = text(input, 'name', 'Room name', { max: 40 })
      const sameBuilding = db.rooms.filter((r) => r.building_id === buildingId) as unknown as Row[]
      if (unique(sameBuilding, existing?.id ?? null, (r) => String(r.name), name)) throw new FieldError('name', 'This building already has a room with this name.')
      return {
        ...(existing ?? { id, is_active: true }),
        building_id: buildingId,
        name,
        room_type_id: ref(input, 'room_type_id', 'Room type', db.room_types) as string,
        capacity: int(input, 'capacity', 'Capacity', { min: 1, max: 2000 }) as number,
      } as RoomRow & Row
    },
  },

  'room-priority-rules': {
    table: 'room_priority_rules',
    prefix: 'rp',
    deletable: true,
    deactivatable: false,
    build(input, db, existing, id) {
      const roomId = existing ? (existing.room_id as string) : (ref(input, 'room_id', 'Room', db.rooms.filter((r) => r.is_active)) as string)
      const departmentId = ref(input, 'department_id', 'Department', db.departments.filter((d) => d.is_active || d.id === existing?.department_id)) as string
      const day = input.day
      if (!DAYS.includes(day as Day)) throw new FieldError('day', 'Choose a day.')
      const start = time(input, 'start_time', 'Start time') as string
      const end = time(input, 'end_time', 'End time') as string
      endAfterStart(start, end)
      const clash = db.room_priority_rules.find(
        (r) =>
          r.id !== existing?.id &&
          r.room_id === roomId &&
          r.day === day &&
          toMinutes(r.start_time) < toMinutes(end) &&
          toMinutes(start) < toMinutes(r.end_time),
      )
      if (clash) throw new FieldError('start_time', `This overlaps the ${clash.day} ${clash.start_time}–${clash.end_time} rule of this room.`)
      return { id: existing?.id ?? id, room_id: roomId, department_id: departmentId, day: day as Day, start_time: start, end_time: end } satisfies RoomPriorityRuleRow
    },
  },
}

export const isConfigResource = (value: string): value is ConfigResource => value in DEFS

/** Next free block letters for a course, year level and semester type. */
export function nextLetters(db: SchoolData, courseId: string, year: number, typeId: string, count: number): string[] {
  const used = new Set(
    db.blocks.filter((b) => b.course_id === courseId && b.year_level === year && b.semester_type_id === typeId).map((b) => letterIndex(b.letter)),
  )
  const out: string[] = []
  for (let i = 0; i < 702 && out.length < count; i++) if (!used.has(i)) out.push(blockLetter(i))
  return out
}

// ---------- Generic operations ----------

const tableRows = (db: SchoolData, def: ResourceDef) => db[def.table] as unknown as Row[]
const withRows = (db: SchoolData, def: ResourceDef, rows: Row[]): SchoolData => ({ ...db, [def.table]: rows })

export function listResource(resource: ConfigResource, db: SchoolData): ConfigResult<{ rows: Row[] }> {
  const def = DEFS[resource]
  const rows = tableRows(db, def)
  return done({ rows: def.scope ? def.scope(rows, db) : rows }, null)
}

function catchField(fn: () => ConfigResult): ConfigResult {
  try {
    return fn()
  } catch (error) {
    if (error instanceof FieldError) return fail(400, error.message, error.field)
    throw error
  }
}

export function createResource(resource: ConfigResource, input: Input, db: SchoolData, newId: string): ConfigResult {
  const def = DEFS[resource]
  const refused = def.guard?.(db, null)
  if (refused) return fail(409, refused)
  return catchField(() => {
    const row = def.build(input, db, null, `${def.prefix}-${newId}`)
    return done({ row }, withRows(db, def, [...tableRows(db, def), row]), 201)
  })
}

export function updateResource(resource: ConfigResource, id: string, input: Input, db: SchoolData): ConfigResult {
  const def = DEFS[resource]
  const existing = tableRows(db, def).find((r) => r.id === id)
  if (!existing) return fail(404, 'That record no longer exists.')
  const refused = def.guard?.(db, existing)
  if (refused) return fail(409, refused)
  return catchField(() => {
    const row = def.build(input, db, existing, id)
    return done({ row }, withRows(db, def, tableRows(db, def).map((r) => (r.id === id ? row : r))))
  })
}

export function deleteResource(resource: ConfigResource, id: string, db: SchoolData): ConfigResult {
  const def = DEFS[resource]
  const existing = tableRows(db, def).find((r) => r.id === id)
  if (!existing) return fail(404, 'That record no longer exists.')
  if (!def.deletable) return fail(409, 'This record is never deleted. Deactivate it instead.')
  const refused = def.guard?.(db, existing)
  if (refused) return fail(409, refused)
  const usage = describeUsage(usageOf(resource, id, db))
  if (usage) return fail(409, `Cannot delete: it is used by ${usage}.${def.deactivatable ? ' Use Deactivate instead.' : ''}`)
  let next = withRows(db, def, tableRows(db, def).filter((r) => r.id !== id))
  // Deleting a TESDA batch also deletes its scheduled slots (flowchart 07, note 8).
  if (resource === 'tesda-batches') next = { ...next, schedule_entries: next.schedule_entries.filter((s) => s.batch_id !== id) }
  return done(null, next, 204)
}

export function setActive(resource: ConfigResource, id: string, active: boolean, db: SchoolData): ConfigResult {
  const def = DEFS[resource]
  if (!def.deactivatable) return fail(409, 'This record cannot be deactivated.')
  const existing = tableRows(db, def).find((r) => r.id === id)
  if (!existing) return fail(404, 'That record no longer exists.')
  if (!active && resource === 'faculties') {
    const slots = usageOf('faculties', id, db)['scheduled slots']
    if (slots > 0) {
      return { ok: false, status: 409, code: 'FACULTY_HAS_SLOTS', message: `This teacher has ${plural(slots, 'scheduled slot')}.`, extra: { slotCount: slots } }
    }
  }
  const row = { ...existing, is_active: active }
  return done({ row }, withRows(db, def, tableRows(db, def).map((r) => (r.id === id ? row : r))))
}

// ---------- Special operations ----------

/** Creates `count` blocks at once, named from the next free letters, with no headcount or shift yet. */
export function createSeveralBlocks(input: Input, db: SchoolData, newId: () => string): ConfigResult {
  return catchField(() => {
    const courseId = ref(input, 'course_id', 'Course', db.courses.filter((c) => c.is_active)) as string
    const year = int(input, 'year_level', 'Year level', { min: 1, max: 20 }) as number
    checkYearLevel(db, courseId, year)
    const typeId = ref(input, 'semester_type_id', 'Semester type', db.semester_types.filter((t) => t.is_active)) as string
    const count = int(input, 'count', 'Number of blocks', { min: 1, max: 50 }) as number
    const letters = nextLetters(db, courseId, year, typeId, count)
    if (letters.length < count) throw new FieldError('count', `Only ${letters.length} block letters are left for this year level.`)
    const course = db.courses.find((c) => c.id === courseId) as CourseRow
    const type = db.semester_types.find((t) => t.id === typeId) as SemesterTypeRow
    const rows: BlockRow[] = letters.map((letter) => ({
      id: `b-${newId()}`,
      course_id: courseId,
      year_level: year,
      semester_type_id: typeId,
      letter,
      name: `${course.code}${year}${type.code}${letter}`,
      headcount: null,
      merge_eligible: false,
      time_shift_id: null,
      custom_start: null,
      custom_end: null,
      is_active: true,
    }))
    return done({ rows }, { ...db, blocks: [...db.blocks, ...rows] }, 201)
  })
}

/** Program year-level ranges (set on Courses). A range cannot shrink past a year level in use. */
export function updateProgram(id: string, input: Input, db: SchoolData): ConfigResult {
  const program = db.programs.find((p) => p.id === id)
  if (!program) return fail(404, 'That program does not exist.')
  return catchField(() => {
    const min = int(input, 'min_year', 'Lowest year level', { min: 1, max: 20 }) as number
    const max = int(input, 'max_year', 'Highest year level', { min: 1, max: 20 }) as number
    if (min > max) throw new FieldError('max_year', 'The highest year level must be at least the lowest.')
    const courseIds = new Set(db.courses.filter((c) => c.program_id === id).map((c) => c.id))
    const used = [
      ...db.blocks.filter((b) => courseIds.has(b.course_id)).map((b) => b.year_level),
      ...db.tesda_batches.filter((b) => courseIds.has(b.course_id)).map((b) => b.year_level),
    ]
    const outside = used.filter((y) => y < min || y > max)
    if (outside.length > 0) {
      throw new FieldError('min_year', `Year level ${Math.min(...outside)}${outside.some((y) => y !== outside[0]) ? ' and others are' : ' is'} still used by blocks or batches.`)
    }
    const row = { ...program, min_year: min, max_year: max }
    return done({ row }, { ...db, programs: db.programs.map((p) => (p.id === id ? row : p)) })
  })
}

export function updateUnitRules(input: Input, db: SchoolData): ConfigResult {
  return catchField(() => {
    const lecture = Number(input.lecture)
    const lab = Number(input.lab)
    if (!(lecture > 0 && lecture <= 10)) throw new FieldError('lecture', 'Hours per lecture unit must be more than 0 and at most 10.')
    if (!(lab > 0 && lab <= 10)) throw new FieldError('lab', 'Hours per lab unit must be more than 0 and at most 10.')
    const rules = [
      { unit_type: 'lecture' as const, hours_per_unit: lecture },
      { unit_type: 'lab' as const, hours_per_unit: lab },
    ]
    return done({ rows: rules }, { ...db, unit_rules: rules })
  })
}

/** Replaces a subject's ranked teacher list (rank 1 first). */
export function setTeacherPriority(subjectId: string, input: Input, db: SchoolData): ConfigResult {
  if (!db.subjects.some((s) => s.id === subjectId)) return fail(404, 'That subject does not exist.')
  const raw = input.faculty_ids
  if (!Array.isArray(raw) || !raw.every((v) => typeof v === 'string')) return fail(400, 'Body must be { "faculty_ids": string[] }.')
  const ids = raw as string[]
  if (new Set(ids).size !== ids.length) return fail(400, 'A teacher can only appear once in the ranking.', 'faculty_ids')
  const known = new Set(db.faculties.filter((f) => f.is_active).map((f) => f.id))
  if (!ids.every((id) => known.has(id))) return fail(400, 'Only active teachers can be ranked.', 'faculty_ids')
  const rows = ids.map((faculty_id, i) => ({ subject_id: subjectId, faculty_id, rank: i + 1 }))
  return done({ rows }, { ...db, subject_teacher_priority: [...db.subject_teacher_priority.filter((r) => r.subject_id !== subjectId), ...rows] })
}

/** "+ Create New Room Type" micro-modal (flowchart 17, D2.2). */
export function createRoomType(input: Input, db: SchoolData, newId: string): ConfigResult {
  return catchField(() => {
    const name = text(input, 'name', 'Room type', { max: 40 })
    if (unique(db.room_types as unknown as Row[], null, (r) => String(r.name), name)) throw new FieldError('name', 'This room type already exists.')
    const row = { id: `rt-${newId}`, name }
    return done({ row }, { ...db, room_types: [...db.room_types, row] }, 201)
  })
}

/** Room priority rules for several days at once: one row per day (flowchart 17A, note 1). */
export function createPriorityRules(input: Input, db: SchoolData, newId: () => string): ConfigResult {
  const days = Array.isArray(input.days) ? (input.days as unknown[]).filter((d): d is Day => DAYS.includes(d as Day)) : []
  if (days.length === 0) return fail(400, 'Choose at least one day.', 'days')
  let next = db
  const rows: Row[] = []
  for (const day of days) {
    const result = createResource('room-priority-rules', { ...input, day }, next, newId())
    if (!result.ok) return result
    next = result.next as SchoolData
    rows.push((result.body as { row: Row }).row)
  }
  return done({ rows }, next, 201)
}

/**
 * Faculty Departure (flowchart 16). Option A unassigns only this teacher's
 * slots in non-archived terms and logs each as a Faculty Departure exception.
 * Option B does the same and asks the caller to run a full Re-Generate of the
 * active term. Both deactivate the teacher in the same change.
 */
export function departFaculty(id: string, input: Input, db: SchoolData, newId: () => string): ConfigResult {
  const option = input.option
  if (option !== 'A' && option !== 'B') return fail(400, 'Choose Option A or Option B.')
  const faculty = db.faculties.find((f) => f.id === id)
  if (!faculty) return fail(404, 'That teacher no longer exists.')
  const live = liveTermIds(db)
  const affected = db.schedule_entries.filter((s) => s.faculty_id === id && live.has(s.term_id))
  const entries = db.schedule_entries.map((s) => (s.faculty_id === id && live.has(s.term_id) ? { ...s, faculty_id: null } : s))
  const exceptions = affected.map((s) => ({
    id: `ex-${newId()}`,
    term_id: s.term_id,
    status: 'Open' as const,
    reason: 'Faculty Departure',
    block_id: s.block_id ?? null,
    subject_id: s.subject_id,
    session_type: s.session_type,
    detail: `${s.day} ${s.start_time}-${s.end_time}: ${faculty.name} left, so this slot has no teacher.`,
  }))
  const next: SchoolData = {
    ...db,
    faculties: db.faculties.map((f) => (f.id === id ? { ...f, is_active: false } : f)),
    schedule_entries: entries,
    schedule_exceptions: [...db.schedule_exceptions, ...exceptions],
  }
  return done({ vacated: affected.length, regenerate: option === 'B' }, next)
}

export function usageResult(resource: ConfigResource, id: string, db: SchoolData): ConfigResult {
  const def = DEFS[resource]
  if (!tableRows(db, def).some((r) => r.id === id)) return fail(404, 'That record no longer exists.')
  return done({ usage: usageOf(resource, id, db) }, null)
}

/** Everything the forms need for their dropdowns, in one call. */
export function lookups(db: SchoolData) {
  return {
    semester_types: db.semester_types,
    departments: db.departments,
    programs: db.programs,
    courses: db.courses,
    time_shifts: db.time_shifts,
    buildings: db.buildings,
    room_types: db.room_types,
    rooms: db.rooms,
    employment_types: db.employment_types,
    subjects: db.subjects.map(({ id, code, title, is_active, lecture_units, lab_units }) => ({ id, code, title, is_active, lecture_units, lab_units })),
    faculties: db.faculties.map(({ id, name, department_id, is_active }) => ({ id, name, department_id, is_active })),
    unit_rules: db.unit_rules,
    workspace_term: workspaceTerm(db),
  }
}

export const teacherPriority = (subjectId: string, db: SchoolData) =>
  db.subject_teacher_priority.filter((r) => r.subject_id === subjectId).sort((a, b) => a.rank - b.rank)

export const curriculumOf = (courseId: string, db: SchoolData) => ({
  versions: db.curriculum_versions.filter((v) => v.course_id === courseId).sort((a, b) => b.effective_year - a.effective_year),
  rows: db.curriculum.filter((c) => c.course_id === courseId),
})
