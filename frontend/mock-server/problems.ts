// DEV ONLY: Problem Reports (flowchart 22): the report, Auto-Fill of vacated
// slots, manual Force Assign / Lock with the E4.1 warnings, and Finalize.
// Pure, no Node imports (the in-browser mock uses it too).

import {
  blockWindow,
  canTeach,
  dayPatterns,
  isCompleteTeacher,
  teacherGroups,
  teacherLoads,
  teachesLevel,
  toMinutes,
  toTime,
} from './engine.ts'
import { DAYS, listTerms, type Day, type ScheduleEntryRow, type SchoolData, type SessionType, type TermDto } from './school.ts'
import type { ScheduleResponse } from './schedule.ts'

// ---------- API shapes ----------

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

const SETUP_REASONS = new Set(['No Curriculum', 'Subject Not Offered'])

const ok = (body: unknown, next: SchoolData | null = null): ScheduleResponse => ({ status: 200, body, next })
const fail = (status: number, message: string, extra: Record<string, unknown> = {}): ScheduleResponse => ({
  status,
  body: { ok: false, message, ...extra },
  next: null,
})

function workspace(db: SchoolData) {
  const list = listTerms(db)
  return {
    dto: list.terms.find((t) => t.id === list.workspaceTermId) ?? null,
    row: db.academic_terms.find((t) => t.id === list.workspaceTermId) ?? null,
  }
}

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1

// ---------- the report (4.1) ----------

export function problemsView(db: SchoolData): ProblemsViewDto {
  const { dto, row } = workspace(db)
  if (!row) return { term: null, hasSchedule: false, finalizedAt: null, items: [], unassignedSlots: 0 }
  const entries = db.schedule_entries.filter((s) => s.term_id === row.id)
  const items = db.schedule_exceptions
    .filter((e) => e.term_id === row.id && e.status === 'Open')
    .map((e): ProblemItemDto => {
      const subject = db.subjects.find((s) => s.id === e.subject_id)
      const block = db.blocks.find((b) => b.id === e.block_id)
      const entry = e.entry_id ? entries.find((s) => s.id === e.entry_id) : undefined
      const vacated = entry !== undefined && entry.faculty_id === null
      return {
        id: e.id,
        reason: e.reason,
        detail: e.detail ?? '',
        createdAt: e.created_at ?? null,
        subjectId: e.subject_id,
        subjectCode: subject?.code ?? null,
        subjectTitle: subject?.title ?? null,
        sessionType: e.session_type ?? null,
        blockId: e.block_id,
        blockName: block?.name ?? null,
        entryId: entry?.id ?? null,
        slot: entry
          ? { day: entry.day, start: entry.start_time, end: entry.end_time, roomName: db.rooms.find((r) => r.id === entry.room_id)?.name ?? null }
          : null,
        fix: SETUP_REASONS.has(e.reason) || !e.session_type ? 'setup' : vacated ? 'auto' : 'manual',
      }
    })
    .sort((a, b) => a.reason.localeCompare(b.reason) || (a.blockName ?? '').localeCompare(b.blockName ?? '', undefined, { numeric: true }))
  return {
    term: dto,
    hasSchedule: entries.length > 0,
    finalizedAt: row.finalized_at ?? null,
    items,
    unassignedSlots: entries.filter((s) => s.faculty_id === null).length,
  }
}

// ---------- shared helpers for resolve ----------

interface Target {
  kind: 'exception' | 'entry'
  id: string
  /** Rows replaced by the change (entry kind): the meeting and its merged partners that day. */
  rows: ScheduleEntryRow[]
  blockIds: string[]
  subjectId: string
  type: SessionType
  /** Open exceptions this change resolves. */
  exceptionIds: string[]
}

function findTarget(db: SchoolData, termId: string, kind: string, id: string): Target | string {
  const entries = db.schedule_entries.filter((s) => s.term_id === termId)
  if (kind === 'entry') {
    const entry = entries.find((s) => s.id === id)
    if (!entry) return 'That slot no longer exists.'
    const rows = entry.merged_group_id ? entries.filter((s) => s.merged_group_id === entry.merged_group_id && s.day === entry.day) : [entry]
    const rowIds = new Set(rows.map((r) => r.id))
    return {
      kind: 'entry',
      id,
      rows,
      blockIds: rows.map((r) => r.block_id),
      subjectId: entry.subject_id,
      type: entry.session_type,
      exceptionIds: db.schedule_exceptions.filter((e) => e.status === 'Open' && e.entry_id && rowIds.has(e.entry_id)).map((e) => e.id),
    }
  }
  const exception = db.schedule_exceptions.find((e) => e.id === id && e.term_id === termId)
  if (!exception || exception.status !== 'Open') return 'That problem is no longer open.'
  if (exception.entry_id && entries.some((s) => s.id === exception.entry_id)) return findTarget(db, termId, 'entry', exception.entry_id)
  if (!exception.subject_id || !exception.block_id || !exception.session_type || SETUP_REASONS.has(exception.reason)) {
    return 'Fix this problem in the setup data, then re-generate.'
  }
  const same = db.schedule_exceptions.filter(
    (e) =>
      e.term_id === termId &&
      e.status === 'Open' &&
      e.block_id === exception.block_id &&
      e.subject_id === exception.subject_id &&
      e.session_type === exception.session_type,
  )
  return {
    kind: 'exception',
    id,
    rows: [],
    blockIds: [exception.block_id],
    subjectId: exception.subject_id,
    type: exception.session_type,
    exceptionIds: same.map((e) => e.id),
  }
}

const unitsOf = (db: SchoolData, subjectId: string, type: SessionType) => {
  const s = db.subjects.find((x) => x.id === subjectId)
  return s ? (type === 'lecture' ? s.lecture_units : s.lab_units) : 0
}

/** Rows of a whole class: every day of the block(s), subject and session type. */
function classRows(db: SchoolData, entry: ScheduleEntryRow) {
  return db.schedule_entries.filter(
    (s) =>
      s.term_id === entry.term_id &&
      s.subject_id === entry.subject_id &&
      s.session_type === entry.session_type &&
      (entry.merged_group_id ? s.merged_group_id === entry.merged_group_id : s.block_id === entry.block_id),
  )
}

// ---------- options for the resolve modal (4.2) ----------

export function resolveOptions(db: SchoolData, kind: string, id: string): ScheduleResponse {
  const { row: term } = workspace(db)
  if (!term) return fail(409, 'Add an academic term first.')
  const target = findTarget(db, term.id, kind, id)
  if (typeof target === 'string') return fail(404, target)
  const subject = db.subjects.find((s) => s.id === target.subjectId)
  const blocks = target.blockIds.map((b) => db.blocks.find((x) => x.id === b)).filter((b) => b !== undefined)
  if (!subject || blocks.length === 0) return fail(404, 'The subject or block of this problem no longer exists.')
  const programs = blocks.map((b) => db.courses.find((c) => c.id === b.course_id)?.program_id)
  const headcount = blocks.reduce((n, b) => n + (b.headcount ?? 0), 0)
  const units = unitsOf(db, subject.id, target.type)

  const loads = teacherLoads(db, term.id)
  const qualifiedOf = (f: (typeof db.faculties)[number]) => isCompleteTeacher(f) && canTeach(f, subject.id) && programs.every((p) => teachesLevel(f, p))
  const ordered = teacherGroups(db, subject, db.faculties.filter(qualifiedOf)).flat()
  const others = db.faculties.filter((f) => f.is_active && !ordered.includes(f)).sort((a, b) => a.name.localeCompare(b.name))
  const teachers = [...ordered, ...others].map((f) => ({
    id: f.id,
    name: f.name,
    departmentName: db.departments.find((d) => d.id === f.department_id)?.name ?? null,
    qualified: qualifiedOf(f),
    load: loads.get(f.id) ?? 0,
    maxUnits: db.employment_types.find((e) => e.id === f.employment_type_id)?.max_units ?? 0,
  }))

  const wantedType = target.type === 'lecture' ? subject.lecture_room_type_id : subject.lab_room_type_id
  const rooms = db.rooms
    .filter((r) => r.is_active)
    .map((r) => ({
      id: r.id,
      name: r.name,
      capacity: r.capacity,
      typeName: db.room_types.find((t) => t.id === r.room_type_id)?.name ?? '',
      typeMatches: !wantedType || r.room_type_id === wantedType,
    }))
    .sort((a, b) => Number(b.typeMatches) - Number(a.typeMatches) || Number(b.capacity >= headcount) - Number(a.capacity >= headcount) || a.capacity - b.capacity)

  let defaults: ResolveOptionsDto['defaults']
  if (target.kind === 'entry') {
    const r = target.rows[0]
    defaults = { days: [r.day], start: r.start_time, end: r.end_time, roomId: r.room_id ?? rooms[0]?.id ?? '', facultyId: r.faculty_id ?? teachers[0]?.id ?? '' }
  } else {
    const hours = units * (db.unit_rules.find((u) => u.unit_type === target.type)?.hours_per_unit ?? 1)
    const override = target.type === 'lecture' ? subject.lecture_sessions : subject.lab_sessions
    const sessions = Math.max(1, Math.min(DAYS.length, override ?? (hours <= 1 ? 1 : 2)))
    const length = Math.ceil((hours * 60) / sessions / 30) * 30
    const [from, to] = blockWindow(db, blocks[0])
    const fitting = rooms.filter((r) => r.typeMatches && r.capacity >= headcount)
    const qualified = teachers.filter((t) => t.qualified)
    // Suggest the first time, room and teacher with no warnings; else the first time the block is free.
    let suggestion: ResolveOptionsDto['defaults'] | null = null
    let blockFree: ResolveOptionsDto['defaults'] | null = null
    search: for (const days of dayPatterns(sessions)) {
      for (let start = from; start + length <= to; start += 30) {
        const meetings = days.map((day) => ({ day, start, end: start + length }))
        const base = { days, start: toTime(start), end: toTime(start + length) }
        const clashFree = checkAssignment(db, term.id, meetings, '', '', target.blockIds, subject.id, target.type, new Set()).length === 0
        if (!clashFree) continue
        if (!blockFree) {
          // No perfect option may exist (for example no room is big enough): still pick a free room and teacher.
          const clashes = (roomId: string, facultyId: string) =>
            checkAssignment(db, term.id, meetings, roomId, facultyId, target.blockIds, subject.id, target.type, new Set()).filter((w) => w.kind === 'clash').length
          const room = rooms.find((r) => r.typeMatches && clashes(r.id, '') === 0) ?? rooms.find((r) => clashes(r.id, '') === 0) ?? rooms[0]
          const teacher = qualified.find((t) => clashes('', t.id) === 0) ?? qualified[0]
          blockFree = { ...base, roomId: room?.id ?? '', facultyId: teacher?.id ?? '' }
        }
        for (const room of fitting) {
          for (const teacher of qualified) {
            if (checkAssignment(db, term.id, meetings, room.id, teacher.id, target.blockIds, subject.id, target.type, new Set()).length === 0) {
              suggestion = { ...base, roomId: room.id, facultyId: teacher.id }
              break search
            }
          }
        }
      }
    }
    defaults = suggestion ??
      blockFree ?? { days: dayPatterns(sessions)[0], start: toTime(from), end: toTime(from + length), roomId: fitting[0]?.id ?? rooms[0]?.id ?? '', facultyId: qualified[0]?.id ?? '' }
  }

  const joinable: ResolveOptionsDto['joinable'] = []
  if (target.kind === 'exception') {
    const seen = new Set<string>()
    for (const s of db.schedule_entries) {
      if (s.term_id !== term.id || s.subject_id !== subject.id || s.session_type !== target.type || target.blockIds.includes(s.block_id)) continue
      const key = s.merged_group_id ?? s.block_id
      if (seen.has(key)) continue
      seen.add(key)
      const rows = classRows(db, s)
      const names = [...new Set(rows.map((r) => db.blocks.find((b) => b.id === r.block_id)?.name ?? '?'))].join(' + ')
      const days = [...new Set(rows.map((r) => r.day))].join('/')
      joinable.push({ entryId: s.id, label: `${names} · ${days} ${s.start_time}–${s.end_time}` })
    }
  }

  const options: ResolveOptionsDto = {
    kind: target.kind,
    targetId: target.id,
    label: `${subject.code} ${target.type === 'lab' ? 'lab' : 'lecture'} · ${blocks.map((b) => b.name).join(' + ')}`,
    subjectCode: subject.code,
    sessionType: target.type,
    headcount,
    units,
    multiDay: target.kind === 'exception',
    defaults,
    teachers,
    rooms,
    joinable,
  }
  return ok(options)
}

// ---------- Force Assign / Lock (4.3 to 4.7) ----------

interface Meeting {
  day: Day
  start: number
  end: number
}

/** 4.4: clash, capacity and priority checks, plus qualification and load as extra warnings. */
function checkAssignment(
  db: SchoolData,
  termId: string,
  meetings: Meeting[],
  roomId: string,
  facultyId: string,
  blockIds: string[],
  subjectId: string,
  type: SessionType,
  ignore: Set<string>,
): OverrideWarning[] {
  const warnings: OverrideWarning[] = []
  const others = db.schedule_entries.filter((s) => s.term_id === termId && !ignore.has(s.id))
  const room = db.rooms.find((r) => r.id === roomId)
  const teacher = db.faculties.find((f) => f.id === facultyId)
  const blocks = blockIds.map((id) => db.blocks.find((b) => b.id === id)).filter((b) => b !== undefined)
  const name = (id: string) => db.blocks.find((b) => b.id === id)?.name ?? '?'
  const code = (id: string) => db.subjects.find((s) => s.id === id)?.code ?? '?'
  const busy = (m: Meeting, test: (s: ScheduleEntryRow) => boolean) =>
    others.find((s) => s.day === m.day && test(s) && overlaps(toMinutes(s.start_time), toMinutes(s.end_time), m.start, m.end))

  for (const m of meetings) {
    const at = `${m.day} ${toTime(m.start)}–${toTime(m.end)}`
    const t = busy(m, (s) => s.faculty_id === facultyId)
    if (t && teacher) warnings.push({ kind: 'clash', message: `${teacher.name} already teaches ${code(t.subject_id)} (${name(t.block_id)}) on ${at}.` })
    const r = busy(m, (s) => s.room_id === roomId || s.standby_room_id === roomId)
    if (r && room) {
      warnings.push({
        kind: 'clash',
        message: r.room_id === roomId ? `${room.name} is used by ${code(r.subject_id)} (${name(r.block_id)}) on ${at}.` : `${room.name} is held as a standby room on ${at}.`,
      })
    }
    for (const b of blockIds) {
      const c = busy(m, (s) => s.block_id === b)
      if (c) warnings.push({ kind: 'clash', message: `${name(b)} already has ${code(c.subject_id)} on ${at}.` })
    }
    if (room && db.tesda_batches.some((tb) => tb.term_id === termId && tb.start_date && tb.end_date)) {
      const rule = db.room_priority_rules.find(
        (pr) => pr.room_id === room.id && pr.day === m.day && overlaps(toMinutes(pr.start_time), toMinutes(pr.end_time), m.start, m.end),
      )
      const depts = new Set(blocks.map((b) => db.courses.find((c) => c.id === b.course_id)?.department_id))
      if (rule && !depts.has(rule.department_id)) {
        const dept = db.departments.find((d) => d.id === rule.department_id)?.name ?? 'another department'
        warnings.push({ kind: 'priority', message: `${room.name} is reserved for ${dept} on ${at} (room priority rule).` })
      }
    }
  }

  const headcount = blocks.reduce((n, b) => n + (b.headcount ?? 0), 0)
  if (room && room.capacity < headcount) warnings.push({ kind: 'capacity', message: `${room.name} holds ${room.capacity}, but the class has ${headcount} students.` })
  const subject = db.subjects.find((s) => s.id === subjectId)
  const wanted = type === 'lecture' ? subject?.lecture_room_type_id : subject?.lab_room_type_id
  if (room && wanted && room.room_type_id !== wanted) {
    const want = db.room_types.find((t) => t.id === wanted)?.name ?? 'another type'
    warnings.push({ kind: 'capacity', message: `${room.name} is not a ${want} room.` })
  }

  if (teacher) {
    const programs = blocks.map((b) => db.courses.find((c) => c.id === b.course_id)?.program_id)
    if (!isCompleteTeacher(teacher)) warnings.push({ kind: 'qualification', message: `${teacher.name} is inactive or has an incomplete profile.` })
    else if (!canTeach(teacher, subjectId) || !programs.every((p) => teachesLevel(teacher, p))) {
      warnings.push({ kind: 'qualification', message: `${teacher.name} is not set up to teach ${code(subjectId)} at this level.` })
    }
    const withoutTarget = { ...db, schedule_entries: db.schedule_entries.filter((s) => !ignore.has(s.id)) }
    const load = teacherLoads(withoutTarget, termId).get(teacher.id) ?? 0
    const units = unitsOf(db, subjectId, type)
    const max = db.employment_types.find((e) => e.id === teacher.employment_type_id)?.max_units ?? 0
    if (load + units > max) warnings.push({ kind: 'units', message: `${teacher.name} would carry ${load + units} units, over the maximum of ${max}.` })
  }
  return warnings
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export function assign(db: SchoolData, input: Record<string, unknown>, newId: () => string, nowMs: number): ScheduleResponse {
  const { row: term } = workspace(db)
  if (!term) return fail(409, 'Add an academic term first.')
  if (term.is_archived) return fail(409, 'This term is archived and read-only.', { code: 'TERM_ARCHIVED' })

  const kind = input.entry_id ? 'entry' : 'exception'
  const target = findTarget(db, term.id, kind, String(input.entry_id ?? input.exception_id ?? ''))
  if (typeof target === 'string') return fail(404, target)
  const now = new Date(nowMs).toISOString()
  const resolveExceptions = (list: SchoolData['schedule_exceptions']) =>
    list.map((e) => (target.exceptionIds.includes(e.id) ? { ...e, status: 'Resolved' as const, resolved_at: now } : e))
  const clearFinalized = (terms: SchoolData['academic_terms']) => terms.map((t) => (t.id === term.id ? { ...t, finalized_at: null } : t))

  // Section merge: join the class of another block (same subject and session type).
  if (input.mode === 'join') {
    if (target.kind !== 'exception') return fail(400, 'Only an unplaced class can join another class.')
    const anchor = db.schedule_entries.find((s) => s.id === input.join_entry_id && s.term_id === term.id)
    if (!anchor || anchor.subject_id !== target.subjectId || anchor.session_type !== target.type) {
      return fail(400, 'Pick a class with the same subject and session type.', { field: 'join_entry_id' })
    }
    const rows = classRows(db, anchor)
    const group = anchor.merged_group_id ?? `mg-${newId()}`
    const meetings = rows.filter((r, i) => rows.findIndex((x) => x.day === r.day) === i).map((r) => ({ day: r.day, start: toMinutes(r.start_time), end: toMinutes(r.end_time) }))
    const allBlocks = [...new Set([...rows.map((r) => r.block_id), ...target.blockIds])]
    const warnings = checkAssignment(db, term.id, meetings, anchor.room_id ?? '', anchor.faculty_id ?? '', allBlocks, target.subjectId, target.type, new Set(rows.map((r) => r.id)))
    if (warnings.length > 0 && input.confirm_override !== true) return fail(409, 'The change breaks a rule.', { code: 'OVERRIDE_WARNINGS', warnings })
    const template = rows.filter((r, i) => rows.findIndex((x) => x.day === r.day) === i)
    const added: ScheduleEntryRow[] = template.map((r) => ({
      ...r,
      id: `se-${newId()}`,
      block_id: target.blockIds[0],
      merged_group_id: group,
      is_manual_override: true,
      created_at: now,
    }))
    const rowIds = new Set(rows.map((r) => r.id))
    const next: SchoolData = {
      ...db,
      academic_terms: clearFinalized(db.academic_terms),
      schedule_entries: [...db.schedule_entries.map((s) => (rowIds.has(s.id) ? { ...s, merged_group_id: group } : s)), ...added],
      schedule_exceptions: resolveExceptions(db.schedule_exceptions),
    }
    return ok({ ok: true, overridden: warnings.length > 0, resolved: target.exceptionIds.length }, next)
  }

  // Place or move with a chosen teacher, room and time.
  const start = String(input.start ?? '')
  const end = String(input.end ?? '')
  if (!TIME.test(start)) return fail(400, 'Enter a start time.', { field: 'start' })
  if (!TIME.test(end) || toMinutes(end) <= toMinutes(start)) return fail(400, 'The end time must be after the start time.', { field: 'end' })
  const days = (Array.isArray(input.days) ? input.days : []).filter((d): d is Day => (DAYS as readonly string[]).includes(String(d)))
  if (days.length === 0) return fail(400, 'Pick at least one day.', { field: 'days' })
  if (target.kind === 'entry' && days.length !== 1) return fail(400, 'A meeting is on one day.', { field: 'days' })
  const room = db.rooms.find((r) => r.id === input.room_id && r.is_active)
  if (!room) return fail(400, 'Pick an active room.', { field: 'room_id' })
  const teacher = db.faculties.find((f) => f.id === input.faculty_id)
  if (!teacher) return fail(400, 'Pick a teacher.', { field: 'faculty_id' })

  const meetings = days.map((day) => ({ day, start: toMinutes(start), end: toMinutes(end) }))
  const ignore = new Set(target.rows.map((r) => r.id))
  const warnings = checkAssignment(db, term.id, meetings, room.id, teacher.id, target.blockIds, target.subjectId, target.type, ignore)
  if (warnings.length > 0 && input.confirm_override !== true) return fail(409, 'The change breaks a rule.', { code: 'OVERRIDE_WARNINGS', warnings })

  let entries: ScheduleEntryRow[]
  if (target.kind === 'entry') {
    entries = db.schedule_entries.map((s) =>
      ignore.has(s.id)
        ? { ...s, day: days[0], start_time: start, end_time: end, room_id: room.id, faculty_id: teacher.id, is_borrowed: false, standby_room_id: null, is_manual_override: true }
        : s,
    )
  } else {
    const added = days.map(
      (day): ScheduleEntryRow => ({
        id: `se-${newId()}`,
        term_id: term.id,
        subject_id: target.subjectId,
        block_id: target.blockIds[0],
        room_id: room.id,
        faculty_id: teacher.id,
        session_type: target.type,
        day,
        start_time: start,
        end_time: end,
        merged_group_id: null,
        is_borrowed: false,
        standby_room_id: null,
        is_manual_override: true,
        batch_id: null,
        created_at: now,
      }),
    )
    entries = [...db.schedule_entries, ...added]
  }
  const next: SchoolData = {
    ...db,
    academic_terms: clearFinalized(db.academic_terms),
    schedule_entries: entries,
    schedule_exceptions: resolveExceptions(db.schedule_exceptions),
  }
  return ok({ ok: true, overridden: warnings.length > 0, resolved: target.exceptionIds.length }, next)
}

// ---------- Auto-Fill Unassigned Slots (D4.1) ----------

export function autoFill(db: SchoolData, nowMs: number): ScheduleResponse {
  const { row: term } = workspace(db)
  if (!term) return fail(409, 'Add an academic term first.')
  if (term.is_archived) return fail(409, 'This term is archived and read-only.', { code: 'TERM_ARCHIVED' })
  const now = new Date(nowMs).toISOString()

  // One class = the vacated rows of the same block(s), subject and session type; filled together.
  const vacated = db.schedule_entries.filter((s) => s.term_id === term.id && s.faculty_id === null)
  const classes = new Map<string, ScheduleEntryRow[]>()
  for (const s of vacated) {
    const key = `${s.merged_group_id ?? s.block_id}|${s.subject_id}|${s.session_type}`
    classes.set(key, [...(classes.get(key) ?? []), s])
  }

  let entries = db.schedule_entries
  const filledIds = new Set<string>()
  let filledClasses = 0
  for (const rows of classes.values()) {
    const subject = db.subjects.find((x) => x.id === rows[0].subject_id)
    if (!subject) continue
    const programs = rows.map((r) => db.courses.find((c) => c.id === db.blocks.find((b) => b.id === r.block_id)?.course_id)?.program_id)
    const eligible = db.faculties.filter((f) => isCompleteTeacher(f) && canTeach(f, subject.id) && programs.every((p) => teachesLevel(f, p)))
    const current = { ...db, schedule_entries: entries }
    const loads = teacherLoads(current, term.id)
    const units = unitsOf(db, subject.id, rows[0].session_type)
    const rowIds = new Set(rows.map((r) => r.id))
    const free = (facultyId: string) =>
      !entries.some(
        (s) =>
          s.term_id === term.id &&
          s.faculty_id === facultyId &&
          !rowIds.has(s.id) &&
          rows.some((r) => r.day === s.day && overlaps(toMinutes(r.start_time), toMinutes(r.end_time), toMinutes(s.start_time), toMinutes(s.end_time))),
      )
    const pick = teacherGroups(db, subject, eligible)
      .flat()
      .find((f) => {
        const max = db.employment_types.find((e) => e.id === f.employment_type_id)?.max_units ?? 0
        return (loads.get(f.id) ?? 0) + units <= max && free(f.id)
      })
    if (!pick) continue
    // Saved unlocked (4.6): the lock flag stays as it was.
    entries = entries.map((s) => (rowIds.has(s.id) ? { ...s, faculty_id: pick.id } : s))
    rows.forEach((r) => filledIds.add(r.id))
    filledClasses += 1
  }

  const exceptions = db.schedule_exceptions.map((e) =>
    e.status === 'Open' && e.entry_id && filledIds.has(e.entry_id) ? { ...e, status: 'Resolved' as const, resolved_at: now } : e,
  )
  const next: SchoolData | null =
    filledIds.size > 0
      ? {
          ...db,
          academic_terms: db.academic_terms.map((t) => (t.id === term.id ? { ...t, finalized_at: null } : t)),
          schedule_entries: entries,
          schedule_exceptions: exceptions,
        }
      : null
  return ok({ ok: true, filledSlots: filledIds.size, filledClasses, stillOpen: vacated.length - filledIds.size }, next)
}

// ---------- Finalize (D4.4, 4.8) ----------

export function finalize(db: SchoolData, input: Record<string, unknown>, nowMs: number): ScheduleResponse {
  const { row: term } = workspace(db)
  if (!term) return fail(409, 'Add an academic term first.')
  if (term.is_archived) return fail(409, 'This term is archived and read-only.', { code: 'TERM_ARCHIVED' })
  if (!db.schedule_entries.some((s) => s.term_id === term.id)) return fail(409, 'Generate a schedule before finalizing it.')
  const open = db.schedule_exceptions.filter((e) => e.term_id === term.id && e.status === 'Open').length
  if (open > 0 && input.confirm_open !== true) return fail(409, `${open} problems are still open. Finalize anyway?`, { code: 'OPEN_PROBLEMS', open })
  const finalizedAt = new Date(nowMs).toISOString()
  const next = { ...db, academic_terms: db.academic_terms.map((t) => (t.id === term.id ? { ...t, finalized_at: finalizedAt } : t)) }
  return ok({ ok: true, finalizedAt, open }, next)
}

/** `path` is the part after /api/schedule/problems (may be empty). */
export function routeProblems(method: string, path: string, input: Record<string, unknown>, db: SchoolData, newId: () => string, nowMs: number): ScheduleResponse {
  const [a, b, c] = path.split('/').filter(Boolean).map(decodeURIComponent)
  if (!a && method === 'GET') return ok(problemsView(db))
  if (a === 'options' && b && c && method === 'GET') return resolveOptions(db, b, c)
  if (a === 'assign' && method === 'POST') return assign(db, input, newId, nowMs)
  if (a === 'auto-fill' && method === 'POST') return autoFill(db, nowMs)
  if (a === 'finalize' && method === 'POST') return finalize(db, input, nowMs)
  return fail(404, `No problems route for ${method} ${path}.`)
}
