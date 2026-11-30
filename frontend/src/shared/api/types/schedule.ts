// Pure types (no runtime code): shared by the frontend client and mock-server.
import type { Day, SessionType, TermDto } from './school.ts'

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

export interface TermScheduleSummaryDto {
  term: TermDto
  slotCount: number
  openExceptions: number
  generatedAt: string | null
  finalizedAt: string | null
}
