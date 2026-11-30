import type { ScheduleSlot, Term } from '@/shared/api'
import { toCsv } from '@/shared/lib'

/** The four CSV types of flowchart 23 (D5.1). */
export type ScheduleCsvKind = 'master' | 'room' | 'teacher' | 'block'

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Day, then start time, then the first column of the scope. */
export const sortSlots = (slots: ScheduleSlot[], by: (s: ScheduleSlot) => string = (s) => s.blockName) =>
  [...slots].sort(
    (a, b) =>
      DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) || a.start.localeCompare(b.start) || by(a).localeCompare(by(b)),
  )

const sessionLabel = (s: ScheduleSlot) => (s.sessionType === 'lecture' ? 'Lecture' : 'Lab')
const roomLabel = (s: ScheduleSlot) => (s.roomName ? `${s.roomName}${s.buildingName ? ` (${s.buildingName})` : ''}` : 'No room')

/** "_AY2025-2026_1stSem" (flowchart 23, note 3). */
export function termStamp(term: Term) {
  const sem = term.semesterCode === '1' ? '1stSem' : term.semesterCode === '2' ? '2ndSem' : term.semesterName.replace(/\s+/g, '')
  return `AY${term.academicYear}_${sem}`
}

const safe = (name: string) => name.trim().replace(/[^\w-]+/g, '_')

export function scheduleFileName(kind: ScheduleCsvKind, term: Term, entityName?: string) {
  const base =
    kind === 'master' ? 'Master_Room_Schedule' : `${kind === 'room' ? 'Room' : kind === 'teacher' ? 'Teacher' : 'Block'}_${safe(entityName ?? '')}`
  return `${base}_${termStamp(term)}.csv`
}

/**
 * Builds one of the four CSV files from the slots of one term. For an
 * entity file, pass only that entity's slots.
 */
export function scheduleCsv(kind: ScheduleCsvKind, slots: ScheduleSlot[]): string {
  const teacher = (s: ScheduleSlot) => s.facultyName ?? 'Unassigned'
  const merged = (s: ScheduleSlot) => (s.mergedWith.length > 0 ? s.mergedWith.join(' + ') : '')
  const notes = (s: ScheduleSlot) =>
    [s.isBorrowed ? `Borrowed (standby ${s.standbyRoomName ?? '?'})` : '', s.isLocked ? 'Locked' : ''].filter(Boolean).join('; ')

  if (kind === 'master' || kind === 'room') {
    const rows = [...slots].sort(
      (a, b) => roomLabel(a).localeCompare(roomLabel(b)) || DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) || a.start.localeCompare(b.start),
    )
    return toCsv([
      ['Room', 'Day', 'Start', 'End', 'Subject Code', 'Subject Title', 'Session', 'Block', 'Merged With', 'Teacher', 'Notes'],
      ...rows.map((s) => [roomLabel(s), s.day, s.start, s.end, s.subjectCode, s.subjectTitle, sessionLabel(s), s.blockName, merged(s), teacher(s), notes(s)]),
    ])
  }
  if (kind === 'teacher') {
    // A merged class is one teaching slot: list it once.
    const seen = new Set<string>()
    const rows = sortSlots(slots).filter((s) => {
      const key = s.mergedGroupId ? `${s.mergedGroupId}|${s.day}` : s.id
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    return toCsv([
      ['Day', 'Start', 'End', 'Subject Code', 'Subject Title', 'Session', 'Units', 'Blocks', 'Room', 'Notes'],
      ...rows.map((s) => [s.day, s.start, s.end, s.subjectCode, s.subjectTitle, sessionLabel(s), s.units, [s.blockName, ...s.mergedWith].join(' + '), roomLabel(s), notes(s)]),
    ])
  }
  return toCsv([
    ['Day', 'Start', 'End', 'Subject Code', 'Subject Title', 'Session', 'Room', 'Teacher', 'Merged With', 'Notes'],
    ...sortSlots(slots).map((s) => [s.day, s.start, s.end, s.subjectCode, s.subjectTitle, sessionLabel(s), roomLabel(s), teacher(s), merged(s), notes(s)]),
  ])
}
