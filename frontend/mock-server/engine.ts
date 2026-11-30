// DEV ONLY: a TypeScript stand-in for the schedule engine (flowchart pages 19
// and 20) so the Generate Schedule screens work before the FastAPI engine
// exists. Pure and deterministic: it takes the school data and returns the new
// slots and exceptions. No Node imports (the in-browser mock uses it too).

import {
  DAYS,
  type BlockRow,
  type Day,
  type FacultyRow,
  type RoomRow,
  type ScheduleEntryRow,
  type ScheduleExceptionRow,
  type SchoolData,
  type SessionType,
  type SubjectRow,
  type TermRow,
} from './school.ts'

export const EXCEPTION_REASONS = [
  'No Room Available',
  'No Qualified Teacher Available',
  'Schedule Clash',
  'No Curriculum',
  'Subject Not Offered',
  'Faculty Departure',
] as const
export type ExceptionReason = (typeof EXCEPTION_REASONS)[number]

export interface EngineResult {
  /** Every slot of the term after the run: the slots it started with (some moved) plus the new ones. */
  entries: ScheduleEntryRow[]
  /** Exceptions logged by this run. */
  exceptions: ScheduleExceptionRow[]
  placedItems: number
  /** Borrowed regular slots moved to their standby room to free a TESDA-priority room. */
  movedSlots: number
}

export interface EngineOptions {
  /** Place only these blocks (TESDA Placement places one batch). */
  onlyBlockIds?: ReadonlySet<string>
}

// ---------- time helpers ----------

export const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}
export const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
/**
 * Text order shared with the Python engine: case-insensitive, ties broken by
 * code-point order. Not locale-aware on purpose, so both engines agree.
 */
export const cmpText = (a: string, b: string) => {
  const [la, lb] = [a.toLowerCase(), b.toLowerCase()]
  if (la !== lb) return la < lb ? -1 : 1
  return a === b ? 0 : a < b ? -1 : 1
}
const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1

const STEP = 30
const DEFAULT_WINDOW: [number, number] = [toMinutes('07:30'), toMinutes('17:30')]

/** Day patterns per sessions per week (flowchart 19, note 4). */
export function dayPatterns(sessions: number): Day[][] {
  if (sessions <= 1) return DAYS.map((d) => [d])
  if (sessions === 2) return [['Mon', 'Thu'], ['Tue', 'Fri'], ['Wed', 'Sat']]
  if (sessions === 3) return [['Mon', 'Wed', 'Fri'], ['Tue', 'Thu', 'Sat']]
  return [DAYS.slice(0, Math.min(sessions, DAYS.length))]
}

/** Busy intervals per "kind:id|day". */
class Busy {
  private map = new Map<string, [number, number][]>()
  add(key: string, day: Day, start: number, end: number) {
    const k = `${key}|${day}`
    const list = this.map.get(k) ?? []
    list.push([start, end])
    this.map.set(k, list)
  }
  remove(key: string, day: Day, start: number, end: number) {
    const list = this.map.get(`${key}|${day}`) ?? []
    const i = list.findIndex(([s, e]) => s === start && e === end)
    if (i >= 0) list.splice(i, 1)
  }
  free(key: string, day: Day, start: number, end: number) {
    return !(this.map.get(`${key}|${day}`) ?? []).some(([s, e]) => overlaps(s, e, start, end))
  }
  /** Minutes already booked on a day. */
  minutes(key: string, day: Day) {
    return (this.map.get(`${key}|${day}`) ?? []).reduce((n, [s, e]) => n + e - s, 0)
  }
  /** A class that ends when this one starts, or starts when it ends (no idle gap). */
  adjacent(key: string, day: Day, start: number, end: number) {
    return (this.map.get(`${key}|${day}`) ?? []).some(([s, e]) => e === start || s === end)
  }
}

// ---------- shared rules (also used by the Generate prerequisite check) ----------

const startYear = (term: TermRow) => Number.parseInt(term.academic_year.slice(0, 4), 10) || 0

export const isTesdaCourse = (db: SchoolData, courseId: string) => {
  const course = db.courses.find((c) => c.id === courseId)
  const program = db.programs.find((p) => p.id === course?.program_id)
  return program?.name.trim().toUpperCase() === 'TESDA'
}

/** Flowchart 19, note 2: the curriculum version a block follows. */
export function curriculumVersionFor(db: SchoolData, block: BlockRow, term: TermRow) {
  const course = db.courses.find((c) => c.id === block.course_id)
  const program = db.programs.find((p) => p.id === course?.program_id)
  const entryYear = startYear(term) - (block.year_level - (program?.min_year ?? block.year_level))
  const versions = db.curriculum_versions
    .filter((v) => v.course_id === block.course_id)
    .sort((a, b) => a.effective_year - b.effective_year)
  return [...versions].reverse().find((v) => v.effective_year <= entryYear) ?? versions[0] ?? null
}

const subjectOffered = (subject: SubjectRow, term: TermRow) =>
  subject.is_active && (subject.all_semesters || subject.semester_type_ids.includes(term.semester_type_id))

export const isCompleteTeacher = (f: FacultyRow) => f.is_active && !!f.department_id && !!f.employment_type_id

export const teachesLevel = (f: FacultyRow, programId: string | undefined) =>
  f.levels_taught.includes('all') || (programId !== undefined && f.levels_taught.includes(programId))

export const canTeach = (f: FacultyRow, subjectId: string) => f.can_teach_all || f.subject_ids.includes(subjectId)

/**
 * Flowchart 20, note 1: ranked teachers first, then the subject's department,
 * then the rest, each by how many subjects they can teach (most first), then
 * by name. Returns the non-empty groups in order.
 */
export function teacherGroups(db: SchoolData, subject: SubjectRow, eligible: FacultyRow[]): FacultyRow[][] {
  const ranked = db.subject_teacher_priority
    .filter((r) => r.subject_id === subject.id)
    .sort((a, b) => a.rank - b.rank)
    .map((r) => eligible.find((f) => f.id === r.faculty_id))
    .filter((f): f is FacultyRow => f !== undefined)
  const activeSubjects = db.subjects.filter((s) => s.is_active).length
  const skills = (f: FacultyRow) => (f.can_teach_all ? activeSubjects : f.subject_ids.length)
  const rest = eligible.filter((f) => !ranked.includes(f))
  const sameDept = rest.filter((f) => subject.department_id && f.department_id === subject.department_id)
  const otherDept = rest.filter((f) => !sameDept.includes(f))
  const bySkill = (list: FacultyRow[]) => [...list].sort((a, b) => skills(b) - skills(a) || cmpText(a.name, b.name))
  return [ranked, bySkill(sameDept), bySkill(otherDept)].filter((g) => g.length > 0)
}

/** Units a teacher already carries in a term (a merged class counts once). */
export function teacherLoads(db: SchoolData, termId: string): Map<string, number> {
  const load = new Map<string, number>()
  const counted = new Set<string>()
  for (const s of db.schedule_entries) {
    if (s.term_id !== termId || !s.faculty_id) continue
    const key = `${s.faculty_id}|${s.subject_id}|${s.session_type}|${s.merged_group_id ?? s.block_id}`
    const subject = db.subjects.find((x) => x.id === s.subject_id)
    if (counted.has(key) || !subject) continue
    counted.add(key)
    load.set(s.faculty_id, (load.get(s.faculty_id) ?? 0) + (s.session_type === 'lecture' ? subject.lecture_units : subject.lab_units))
  }
  return load
}

// ---------- the engine ----------

interface WorkItem {
  key: string
  blocks: BlockRow[]
  subject: SubjectRow
  type: SessionType
  sessions: number
  /** Minutes per session. */
  length: number
  units: number
  headcount: number
  isTesda: boolean
  batchId: string | null
  departmentId: string | null
  programId: string | undefined
  window: [number, number]
  eligible: FacultyRow[]
}

interface Context {
  db: SchoolData
  term: TermRow
  newId: () => string
  now: string
  /** Working copy of the term's slots: the starting slots (cloned, may be moved) plus the new ones. */
  rows: ScheduleEntryRow[]
}

export function blockWindow(db: SchoolData, block: BlockRow): [number, number] {
  if (block.custom_start && block.custom_end) return [toMinutes(block.custom_start), toMinutes(block.custom_end)]
  const shift = db.time_shifts.find((s) => s.id === block.time_shift_id)
  return shift ? [toMinutes(shift.start_time), toMinutes(shift.end_time)] : DEFAULT_WINDOW
}

/**
 * Places classes for a term around the slots it already has. Generate passes
 * the data with the automated slots and the clearable exceptions removed, so
 * only locked slots remain; TESDA Placement passes the whole term and one
 * batch's blocks.
 */
export function runEngine(db: SchoolData, term: TermRow, newId: () => string, now: string, options: EngineOptions = {}): EngineResult {
  const existing = db.schedule_entries.filter((s) => s.term_id === term.id)
  const ctx: Context = { db, term, newId, now, rows: existing.map((s) => ({ ...s })) }
  const exceptions: ScheduleExceptionRow[] = []
  const logException = (reason: ExceptionReason, block: BlockRow, subject: SubjectRow | null, type: SessionType | null, detail: string) =>
    exceptions.push({
      id: `ex-${newId()}`,
      term_id: term.id,
      status: 'Open',
      reason,
      subject_id: subject?.id ?? null,
      block_id: block.id,
      session_type: type,
      detail,
      created_at: now,
    })

  const unitsFor = (s: SubjectRow, type: SessionType) => (type === 'lecture' ? s.lecture_units : s.lab_units)
  const hoursPerUnit = (type: SessionType) => db.unit_rules.find((r) => r.unit_type === type)?.hours_per_unit ?? (type === 'lecture' ? 1 : 3)

  // Occupancy and teaching loads start from the slots the term already has (flowchart 19, 3.6).
  const busy = new Busy()
  const load = new Map<string, number>()
  const counted = new Set<string>()
  for (const s of existing) {
    const [start, end] = [toMinutes(s.start_time), toMinutes(s.end_time)]
    if (s.room_id) busy.add(`room:${s.room_id}`, s.day, start, end)
    if (s.standby_room_id) busy.add(`room:${s.standby_room_id}`, s.day, start, end)
    if (s.block_id) busy.add(`block:${s.block_id}`, s.day, start, end)
    if (s.faculty_id) {
      busy.add(`fac:${s.faculty_id}`, s.day, start, end)
      const key = `${s.faculty_id}|${s.subject_id}|${s.session_type}|${s.merged_group_id ?? s.block_id}`
      const subject = db.subjects.find((x) => x.id === s.subject_id)
      if (!counted.has(key) && subject) {
        counted.add(key)
        load.set(s.faculty_id, (load.get(s.faculty_id) ?? 0) + unitsFor(subject, s.session_type))
      }
    }
  }

  // ----- work list (flowchart 19, 3.6 to 3.7) -----
  const teachers = db.faculties.filter(isCompleteTeacher)
  const batchesWithDates = db.tesda_batches.filter((b) => b.term_id === term.id && b.start_date && b.end_date)
  const items: WorkItem[] = []
  const blocks = db.blocks
    .filter((b) => b.is_active && b.semester_type_id === term.semester_type_id && (b.headcount ?? 0) > 0)
    .filter((b) => db.courses.find((c) => c.id === b.course_id)?.is_active)
    .filter((b) => !options.onlyBlockIds || options.onlyBlockIds.has(b.id))
    .sort((a, b) => cmpText(a.name, b.name))

  for (const block of blocks) {
    const course = db.courses.find((c) => c.id === block.course_id)
    const version = curriculumVersionFor(db, block, term)
    const rows = version
      ? db.curriculum.filter((r) => r.version_id === version.id && r.year_level === block.year_level && r.semester_type_id === term.semester_type_id)
      : []
    if (rows.length === 0) {
      logException('No Curriculum', block, null, null, `${block.name} has no curriculum rows for this year level and semester.`)
      continue
    }
    const isTesda = isTesdaCourse(db, block.course_id)
    const batch = isTesda ? batchesWithDates.find((b) => b.course_id === block.course_id && b.year_level === block.year_level) : undefined
    // A TESDA block with a missing or pending batch is left out silently (TESDA Placement places it later).
    if (isTesda && !batch) continue

    for (const row of rows) {
      const subject = db.subjects.find((s) => s.id === row.subject_id)
      if (!subject) continue
      if (!subjectOffered(subject, term)) {
        logException('Subject Not Offered', block, subject, null, `${subject.code} is inactive or not taught in this semester.`)
        continue
      }
      for (const type of ['lecture', 'lab'] as const) {
        const units = unitsFor(subject, type)
        if (units <= 0) continue
        if (existing.some((s) => s.block_id === block.id && s.subject_id === subject.id && s.session_type === type)) continue
        const hours = units * hoursPerUnit(type)
        const override = type === 'lecture' ? subject.lecture_sessions : subject.lab_sessions
        const sessions = Math.max(1, Math.min(DAYS.length, override ?? (hours <= 1 ? 1 : 2)))
        const length = Math.ceil((hours * 60) / sessions / STEP) * STEP
        items.push({
          key: `${block.id}|${subject.id}|${type}`,
          blocks: [block],
          subject,
          type,
          sessions,
          length,
          units,
          headcount: block.headcount ?? 0,
          isTesda,
          batchId: batch?.id ?? null,
          departmentId: course?.department_id ?? null,
          programId: course?.program_id,
          window: blockWindow(db, block),
          eligible: teachers.filter((f) => canTeach(f, subject.id) && teachesLevel(f, course?.program_id)),
        })
      }
    }
  }

  // Order: TESDA with dates first, then the fewest eligible teachers, then the largest headcount.
  items.sort(
    (a, b) =>
      Number(b.isTesda) - Number(a.isTesda) ||
      a.eligible.length - b.eligible.length ||
      b.headcount - a.headcount ||
      cmpText(a.key, b.key),
  )

  const priorityActive = batchesWithDates.length > 0
  const reservedFor = (roomId: string, day: Day, start: number, end: number) =>
    priorityActive
      ? db.room_priority_rules.find((r) => r.room_id === roomId && r.day === day && overlaps(toMinutes(r.start_time), toMinutes(r.end_time), start, end))
          ?.department_id ?? null
      : null

  let placedItems = 0
  let movedSlots = 0
  const queue = [...items]

  while (queue.length > 0) {
    const item = queue.shift() as WorkItem

    // Cross-course merge (flowchart 19): same subject, session type, year level and semester.
    if (item.blocks[0].merge_eligible) {
      for (let i = 0; i < queue.length; i += 1) {
        const other = queue[i]
        const ob = other.blocks[0]
        const sameShape =
          other.subject.id === item.subject.id &&
          other.type === item.type &&
          ob.merge_eligible &&
          ob.year_level === item.blocks[0].year_level &&
          ob.semester_type_id === item.blocks[0].semester_type_id &&
          !item.blocks.some((b) => b.course_id === ob.course_id)
        const window: [number, number] = [Math.max(item.window[0], other.window[0]), Math.min(item.window[1], other.window[1])]
        if (!sameShape || window[1] - window[0] < item.length) continue
        item.blocks.push(ob)
        item.headcount += other.headcount
        item.window = window
        item.eligible = item.eligible.filter((f) => other.eligible.includes(f))
        queue.splice(i, 1)
        i -= 1
      }
    }

    const outcome = placeItem(ctx, item, busy, load, reservedFor)
    if (outcome.ok) {
      ctx.rows.push(...outcome.entries)
      placedItems += 1
      movedSlots += outcome.moved
    } else {
      for (const block of item.blocks) logException(outcome.reason, block, item.subject, item.type, outcome.detail)
    }
  }

  return { entries: ctx.rows, exceptions, placedItems, movedSlots }
}

type PlaceOutcome = { ok: true; entries: ScheduleEntryRow[]; moved: number } | { ok: false; reason: ExceptionReason; detail: string }

function placeItem(
  ctx: Context,
  item: WorkItem,
  busy: Busy,
  load: Map<string, number>,
  reservedFor: (roomId: string, day: Day, start: number, end: number) => string | null,
): PlaceOutcome {
  const { db } = ctx
  const label = `${item.subject.code} ${item.type} for ${item.blocks.map((b) => b.name).join(' + ')}`
  const roomType = item.type === 'lecture' ? item.subject.lecture_room_type_id : item.subject.lab_room_type_id
  const fits = (r: RoomRow) => r.is_active && (!roomType || r.room_type_id === roomType) && r.capacity >= item.headcount
  const rooms = db.rooms.filter(fits).sort((a, b) => a.capacity - b.capacity || cmpText(a.name, b.name))

  if (item.eligible.length === 0) {
    return { ok: false, reason: 'No Qualified Teacher Available', detail: `No active, complete teacher can teach ${label}.` }
  }
  if (rooms.length === 0) {
    return { ok: false, reason: 'No Room Available', detail: `No active room of the right type holds ${item.headcount} students (${label}).` }
  }

  // Teacher order (flowchart 20, note 1), before the per-time preferences.
  const groups = teacherGroups(db, item.subject, item.eligible)
  const firstChoice = groups[0].slice(0, 3)

  const inWindows = (f: FacultyRow, days: Day[], start: number, end: number) =>
    f.time_windows.length === 0 ||
    days.every((d) => f.time_windows.some((w) => w.day === d && toMinutes(w.start) <= start && end <= toMinutes(w.end)))
  const nextTo = (f: FacultyRow, days: Day[], start: number, end: number) => days.some((d) => busy.adjacent(`fac:${f.id}`, d, start, end))

  // Candidate times, ordered by the first-choice teachers' windows, then adjacency,
  // then the days the block has the least class time on (spreads the week).
  const times: { days: Day[]; start: number; end: number; score: number; spread: number; order: number }[] = []
  dayPatterns(item.sessions).forEach((days, p) => {
    for (let start = item.window[0]; start + item.length <= item.window[1]; start += STEP) {
      const end = start + item.length
      const score =
        (firstChoice.some((f) => f.time_windows.length > 0 && inWindows(f, days, start, end)) ? 2 : 0) +
        (firstChoice.some((f) => nextTo(f, days, start, end)) ? 1 : 0)
      const spread = days.reduce((n, d) => n + item.blocks.reduce((m, b) => m + busy.minutes(`block:${b.id}`, d), 0), 0)
      times.push({ days, start, end, score, spread, order: p * 1000 + start })
    }
  })
  times.sort((a, b) => b.score - a.score || a.spread - b.spread || a.order - b.order)

  let roomFound = false
  let clash = false
  for (const { days, start, end } of times) {
    if (!item.blocks.every((b) => days.every((d) => busy.free(`block:${b.id}`, d, start, end)))) {
      clash = true
      continue
    }

    // Rooms free at this time, with borrowing rules (flowchart 19, D3.4).
    const free = (r: RoomRow) => days.every((d) => busy.free(`room:${r.id}`, d, start, end))
    // TESDA Placement (flowchart 21): a room held only by borrowed regular classes can be
    // freed by moving them to their standby room. A class that is not borrowed never moves.
    const movable = (r: RoomRow): ScheduleEntryRow[] | null => {
      if (!item.isTesda) return null
      const at = ctx.rows.filter(
        (s) => days.includes(s.day) && overlaps(toMinutes(s.start_time), toMinutes(s.end_time), start, end) && (s.room_id === r.id || s.standby_room_id === r.id),
      )
      if (at.length === 0 || at.some((s) => s.room_id !== r.id || !s.is_borrowed || !s.standby_room_id)) return null
      return at
    }
    const toMove = new Map<string, ScheduleEntryRow[]>()
    for (const r of rooms) {
      if (free(r)) continue
      const rows = movable(r)
      if (rows) toMove.set(r.id, rows)
    }
    const borrowedFrom = (r: RoomRow) => days.some((d) => {
      const dept = reservedFor(r.id, d, start, end)
      return dept !== null && dept !== item.departmentId
    })
    const ownPriority = (r: RoomRow) => item.isTesda && days.some((d) => reservedFor(r.id, d, start, end) === item.departmentId)
    const candidates = rooms
      .filter((r) => free(r) || toMove.has(r.id))
      .sort(
        (a, b) =>
          Number(ownPriority(b)) - Number(ownPriority(a)) ||
          Number(toMove.has(a.id)) - Number(toMove.has(b.id)) ||
          Number(borrowedFrom(a)) - Number(borrowedFrom(b)),
      )
    let room: RoomRow | null = null
    let standby: RoomRow | null = null
    for (const r of candidates) {
      if (!borrowedFrom(r)) {
        room = r
        break
      }
      const spare = candidates.find((s) => s.id !== r.id && free(s) && !borrowedFrom(s) && !days.some((d) => reservedFor(s.id, d, start, end) !== null))
      if (spare) {
        room = r
        standby = spare
        break
      }
    }
    if (!room) continue
    roomFound = true

    // Teacher match (flowchart 20): groups in order, preferred windows and adjacency first inside each group.
    const ordered = groups.flatMap((g) =>
      [...g].sort(
        (a, b) =>
          Number(inWindows(b, days, start, end)) - Number(inWindows(a, days, start, end)) ||
          Number(nextTo(b, days, start, end)) - Number(nextTo(a, days, start, end)),
      ),
    )
    let teacher: FacultyRow | null = null
    for (const f of ordered) {
      const max = db.employment_types.find((e) => e.id === f.employment_type_id)?.max_units ?? 0
      if ((load.get(f.id) ?? 0) + item.units > max) continue
      if (!days.every((d) => busy.free(`fac:${f.id}`, d, start, end))) {
        clash = true
        continue
      }
      teacher = f
      break
    }
    if (!teacher) continue

    // Move the borrowed classes that held the room to their standby room (flowchart 21).
    const moving = toMove.get(room.id) ?? []
    for (const row of moving) {
      busy.remove(`room:${room.id}`, row.day, toMinutes(row.start_time), toMinutes(row.end_time))
      row.room_id = row.standby_room_id
      row.is_borrowed = false
      row.standby_room_id = null
    }

    // Save (flowchart 20, 3.12): one row per block and day.
    const group = item.blocks.length > 1 ? `mg-${ctx.newId()}` : null
    const entries: ScheduleEntryRow[] = []
    for (const d of days) {
      busy.add(`room:${room.id}`, d, start, end)
      if (standby) busy.add(`room:${standby.id}`, d, start, end)
      busy.add(`fac:${teacher.id}`, d, start, end)
      for (const b of item.blocks) {
        busy.add(`block:${b.id}`, d, start, end)
        entries.push({
          id: `se-${ctx.newId()}`,
          term_id: ctx.term.id,
          subject_id: item.subject.id,
          block_id: b.id,
          room_id: room.id,
          faculty_id: teacher.id,
          session_type: item.type,
          day: d,
          start_time: toTime(start),
          end_time: toTime(end),
          merged_group_id: group,
          is_borrowed: standby !== null,
          standby_room_id: standby?.id ?? null,
          is_manual_override: false,
          batch_id: item.batchId,
          created_at: ctx.now,
        })
      }
    }
    load.set(teacher.id, (load.get(teacher.id) ?? 0) + item.units)
    return { ok: true, entries, moved: moving.length }
  }

  if (!roomFound) return { ok: false, reason: 'No Room Available', detail: `No free room of the right type at any time in the block's hours (${label}).` }
  return clash
    ? { ok: false, reason: 'Schedule Clash', detail: `Every time that had a free room clashed with the block or the teachers (${label}).` }
    : { ok: false, reason: 'No Qualified Teacher Available', detail: `All qualified teachers are at their unit limit or busy (${label}).` }
}
