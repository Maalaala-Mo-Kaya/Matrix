// DEV ONLY: the Generate Schedule service (flowchart 18) around the mock engine,
// plus an independent checker of the hard constraints. No Node imports.

import { EXCEPTION_REASONS, isCompleteTeacher, runEngine, toMinutes } from './engine.ts'
import { routeProblems } from './problems.ts'
import { dashboardSummary, listTerms, type Day, type SchoolData, type SessionType, type SetupCheckDto, type TermDto } from './school.ts'

// ---------- API shapes (camelCase, as the frontend receives them) ----------

export interface ScheduleSlotDto {
  id: string
  subjectId: string
  subjectCode: string
  subjectTitle: string
  sessionType: SessionType
  units: number
  blockId: string
  blockName: string
  courseCode: string
  yearLevel: number
  roomId: string | null
  roomName: string | null
  buildingName: string | null
  facultyId: string | null
  facultyName: string | null
  day: Day
  start: string
  end: string
  mergedGroupId: string | null
  /** Other blocks in the same merged class. */
  mergedWith: string[]
  isBorrowed: boolean
  standbyRoomName: string | null
  isLocked: boolean
}

export interface ScheduleViewDto {
  term: TermDto | null
  slots: ScheduleSlotDto[]
  generatedAt: string | null
  /** Set by Finalize on Problem Reports; null while the schedule is a draft. */
  finalizedAt: string | null
  openExceptions: number
  /** Open exceptions per reason, in the flowchart's reason order. */
  exceptionsByReason: { reason: string; count: number }[]
}

export interface GenerateSummaryDto {
  slotCount: number
  lockedKept: number
  placedClasses: number
  newExceptions: number
  openExceptions: number
  durationMs: number
}

export type ScheduleResponse = { status: number; body?: unknown; next: SchoolData | null }

const ok = (body: unknown, next: SchoolData | null = null): ScheduleResponse => ({ status: 200, body, next })
const fail = (status: number, message: string, extra: Record<string, unknown> = {}): ScheduleResponse => ({
  status,
  body: { ok: false, message, ...extra },
  next: null,
})

const workspace = (db: SchoolData) => {
  const list = listTerms(db)
  const dto = list.terms.find((t) => t.id === list.workspaceTermId) ?? null
  const row = db.academic_terms.find((t) => t.id === list.workspaceTermId) ?? null
  return { dto, row }
}

/** Flowchart 18, 3.2 and 3.13: the Master Schedule of the workspace term. */
export function scheduleView(db: SchoolData): ScheduleViewDto {
  const { dto, row } = workspace(db)
  if (!row) return { term: null, slots: [], generatedAt: null, finalizedAt: null, openExceptions: 0, exceptionsByReason: [] }
  const entries = db.schedule_entries.filter((s) => s.term_id === row.id)
  const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]))
  const [subjects, blocks, courses, rooms, buildings, faculties] = [
    byId(db.subjects),
    byId(db.blocks),
    byId(db.courses),
    byId(db.rooms),
    byId(db.buildings),
    byId(db.faculties),
  ]
  const slots = entries.map((s): ScheduleSlotDto => {
    const subject = subjects.get(s.subject_id)
    const block = blocks.get(s.block_id)
    const room = s.room_id ? rooms.get(s.room_id) : undefined
    return {
      id: s.id,
      subjectId: s.subject_id,
      subjectCode: subject?.code ?? '?',
      subjectTitle: subject?.title ?? 'Unknown subject',
      sessionType: s.session_type,
      units: subject ? (s.session_type === 'lecture' ? subject.lecture_units : subject.lab_units) : 0,
      blockId: s.block_id,
      blockName: block?.name ?? '?',
      courseCode: (block && courses.get(block.course_id)?.code) ?? '?',
      yearLevel: block?.year_level ?? 0,
      roomId: s.room_id,
      roomName: room?.name ?? null,
      buildingName: (room && buildings.get(room.building_id)?.name) ?? null,
      facultyId: s.faculty_id,
      facultyName: (s.faculty_id && faculties.get(s.faculty_id)?.name) || null,
      day: s.day,
      start: s.start_time,
      end: s.end_time,
      mergedGroupId: s.merged_group_id,
      mergedWith: s.merged_group_id
        ? entries
            .filter((o) => o.merged_group_id === s.merged_group_id && o.block_id !== s.block_id && o.day === s.day)
            .map((o) => blocks.get(o.block_id)?.name ?? '?')
        : [],
      isBorrowed: s.is_borrowed,
      standbyRoomName: (s.standby_room_id && rooms.get(s.standby_room_id)?.name) || null,
      isLocked: s.is_manual_override,
    }
  })
  const open = db.schedule_exceptions.filter((e) => e.term_id === row.id && e.status === 'Open')
  const reasons = [...EXCEPTION_REASONS, ...new Set(open.map((e) => e.reason).filter((r) => !(EXCEPTION_REASONS as readonly string[]).includes(r)))]
  return {
    term: dto,
    slots,
    finalizedAt: row.finalized_at ?? null,
    generatedAt: entries.reduce<string | null>((latest, s) => (!latest || s.created_at > latest ? s.created_at : latest), null),
    openExceptions: open.length,
    exceptionsByReason: reasons.map((reason) => ({ reason, count: open.filter((e) => e.reason === reason).length })).filter((r) => r.count > 0),
  }
}

export interface TermScheduleSummaryDto {
  term: TermDto
  slotCount: number
  openExceptions: number
  generatedAt: string | null
  finalizedAt: string | null
}

/** Flowchart 23, 5.1: every term (active and archived), newest first, with its schedule status. */
export function termSummaries(db: SchoolData): TermScheduleSummaryDto[] {
  return listTerms(db).terms.map((term) => {
    const entries = db.schedule_entries.filter((s) => s.term_id === term.id)
    return {
      term,
      slotCount: entries.length,
      openExceptions: db.schedule_exceptions.filter((e) => e.term_id === term.id && e.status === 'Open').length,
      generatedAt: entries.reduce<string | null>((latest, s) => (!latest || s.created_at > latest ? s.created_at : latest), null),
      finalizedAt: db.academic_terms.find((t) => t.id === term.id)?.finalized_at ?? null,
    }
  })
}

/** Flowchart 18, 3.5 and D3.3: the setup items still missing (empty = ready). */
export function missingPrerequisites(db: SchoolData): SetupCheckDto[] {
  return dashboardSummary(db).setup.filter((check) => !check.ok)
}

/**
 * Flowchart 18 (3.3 to 3.5) and 19 to 20: generate or re-generate the
 * workspace term. Re-Generate needs `confirm_overwrite` (Overwrite
 * Confirmation, 3.4). Nothing changes unless the whole run succeeds.
 */
export function generateSchedule(db: SchoolData, input: Record<string, unknown>, newId: () => string, nowMs: number): ScheduleResponse {
  const { row: term } = workspace(db)
  if (!term) return fail(409, 'Add an academic term first.', { code: 'NO_TERM' })
  if (term.is_archived) return fail(409, 'This term is archived and read-only. View it in Archives.', { code: 'TERM_ARCHIVED' })

  const existing = db.schedule_entries.filter((s) => s.term_id === term.id)
  if (existing.length > 0 && input.confirm_overwrite !== true) {
    return fail(409, 'This term already has a schedule. Confirm the overwrite to re-generate it.', { code: 'SCHEDULE_EXISTS', slotCount: existing.length })
  }

  const missing = missingPrerequisites(db)
  if (missing.length > 0) return fail(422, 'Generation halted: some setup data is missing (E3.1).', { code: 'E3.1', missing })

  const started = Date.now()
  // Re-Generate: clear the automated slots and the open exceptions, except Faculty Departure ones (flowchart 19).
  const cleared: SchoolData = {
    ...db,
    schedule_entries: db.schedule_entries.filter((s) => s.term_id !== term.id || s.is_manual_override),
    schedule_exceptions: db.schedule_exceptions.filter(
      (e) => e.term_id !== term.id || e.status !== 'Open' || e.reason === 'Faculty Departure',
    ),
  }
  const result = runEngine(cleared, term, newId, new Date(nowMs).toISOString())
  const next: SchoolData = {
    ...cleared,
    academic_terms: cleared.academic_terms.map((t) => (t.id === term.id ? { ...t, finalized_at: null } : t)),
    schedule_entries: [...cleared.schedule_entries.filter((s) => s.term_id !== term.id), ...result.entries],
    schedule_exceptions: [...cleared.schedule_exceptions, ...result.exceptions],
  }
  const summary: GenerateSummaryDto = {
    slotCount: result.entries.length,
    lockedKept: result.entries.filter((s) => s.is_manual_override).length,
    placedClasses: result.placedItems,
    newExceptions: result.exceptions.length,
    openExceptions: next.schedule_exceptions.filter((e) => e.term_id === term.id && e.status === 'Open').length,
    durationMs: Date.now() - started,
  }
  return ok({ ok: true, summary }, next)
}

/**
 * Independent checker of the hard constraints (development plan, Phase 5).
 * It shares no placement code with the engine, only the time parser.
 */
export function validateSchedule(db: SchoolData): { ok: boolean; violations: string[] } {
  const { row: term } = workspace(db)
  if (!term) return { ok: true, violations: [] }
  const slots = db.schedule_entries.filter((s) => s.term_id === term.id)
  const violations: string[] = []
  const clash = (key: (s: (typeof slots)[number]) => (string | null)[], what: string) => {
    for (let i = 0; i < slots.length; i += 1) {
      for (let j = i + 1; j < slots.length; j += 1) {
        const [a, b] = [slots[i], slots[j]]
        if (a.day !== b.day || !(toMinutes(a.start_time) < toMinutes(b.end_time) && toMinutes(b.start_time) < toMinutes(a.end_time))) continue
        if (a.merged_group_id && a.merged_group_id === b.merged_group_id) continue
        const shared = key(a).filter((k) => k !== null && key(b).includes(k))
        if (shared.length > 0) violations.push(`${what} ${shared[0]} is double-booked on ${a.day} ${a.start_time} (${a.id}, ${b.id}).`)
      }
    }
  }
  clash((s) => [s.faculty_id], 'Teacher')
  clash((s) => [s.room_id, s.standby_room_id], 'Room')
  clash((s) => [s.block_id], 'Block')

  const loads = new Map<string, Set<string>>()
  for (const s of slots) {
    const subject = db.subjects.find((x) => x.id === s.subject_id)
    const room = db.rooms.find((r) => r.id === s.room_id)
    const block = db.blocks.find((b) => b.id === s.block_id)
    const headcount = s.merged_group_id
      ? slots.filter((o) => o.merged_group_id === s.merged_group_id && o.day === s.day).reduce((n, o) => n + (db.blocks.find((b) => b.id === o.block_id)?.headcount ?? 0), 0)
      : (block?.headcount ?? 0)
    if (room && room.capacity < headcount) violations.push(`Room ${room.name} holds ${room.capacity} but ${s.id} has ${headcount} students.`)
    const wanted = s.session_type === 'lecture' ? subject?.lecture_room_type_id : subject?.lab_room_type_id
    if (room && wanted && room.room_type_id !== wanted) violations.push(`Slot ${s.id} is in a room of the wrong type.`)
    if (s.is_borrowed && !s.standby_room_id) violations.push(`Borrowed slot ${s.id} has no standby room.`)
    if (s.faculty_id) {
      const f = db.faculties.find((x) => x.id === s.faculty_id)
      if (!f || !isCompleteTeacher(f)) violations.push(`Slot ${s.id} has an inactive or incomplete teacher.`)
      else if (!f.can_teach_all && !f.subject_ids.includes(s.subject_id)) violations.push(`${f.name} is not qualified for slot ${s.id}.`)
      const set = loads.get(s.faculty_id) ?? new Set<string>()
      set.add(`${s.subject_id}|${s.session_type}|${s.merged_group_id ?? s.block_id}`)
      loads.set(s.faculty_id, set)
    }
  }
  for (const [facultyId, classes] of loads) {
    const f = db.faculties.find((x) => x.id === facultyId)
    const max = db.employment_types.find((e) => e.id === f?.employment_type_id)?.max_units ?? 0
    const units = [...classes].reduce((n, key) => {
      const [subjectId, type] = key.split('|')
      const subject = db.subjects.find((x) => x.id === subjectId)
      return n + (subject ? (type === 'lecture' ? subject.lecture_units : subject.lab_units) : 0)
    }, 0)
    if (units > max) violations.push(`${f?.name ?? facultyId} has ${units} units, over the maximum of ${max}.`)
  }
  return { ok: violations.length === 0, violations }
}

/** `path` is the part after /api/schedule (may be empty). The caller checks the session. */
export function routeSchedule(method: string, path: string, body: unknown, db: SchoolData, newId: () => string, nowMs: number): ScheduleResponse {
  const m = method.toUpperCase()
  const p = path.replace(/^\/+|\/+$/g, '')
  const input = typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
  if (p === '' && m === 'GET') return ok(scheduleView(db))
  if (p === 'prerequisites' && m === 'GET') return ok({ missing: missingPrerequisites(db) })
  if (p === 'generate' && m === 'POST') return generateSchedule(db, input, newId, nowMs)
  if (p === 'validate' && m === 'GET') return ok(validateSchedule(db))
  if (p === 'terms' && m === 'GET') return ok({ terms: termSummaries(db) })
  if (p === 'problems' || p.startsWith('problems/')) {
      return routeProblems(m, p.slice('problems'.length), input, db, newId, nowMs)
  }
  return fail(404, `No schedule route for ${m} /api/schedule/${p}.`)
}
