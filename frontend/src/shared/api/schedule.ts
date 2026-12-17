// Typed client for the Generate Schedule API (/api/schedule/*). DTO types live in ./types.
import type { CapacityDto, GenerateSummaryDto, ScheduleSlotDto, ScheduleViewDto, TermScheduleSummaryDto } from './types/schedule.ts'
import type { SetupCheckDto } from './types/school.ts'
import type { OverrideWarning, ProblemItemDto, ProblemsViewDto, ResolveOptionsDto } from './types/problems.ts'
import type { Day } from './types/school.ts'
import { api } from './client'

export type { TermScheduleSummaryDto as TermScheduleSummary }
export type { CapacityDto as Capacity, GenerateSummaryDto as GenerateSummary, ScheduleSlotDto as ScheduleSlot, ScheduleViewDto as ScheduleView }
export type { SessionType } from './types/school.ts'

export const scheduleApi = {
  view: async () => (await api.schedule('GET', '')) as ScheduleViewDto,
  prerequisites: async () => ((await api.schedule('GET', 'prerequisites')) as { missing: SetupCheckDto[] }).missing,
  /** Teacher units and block hours against the classes of the workspace term; null without a term. */
  capacity: async () => (await api.schedule('GET', 'capacity')) as CapacityDto | null,
  /**
   * Rejects with ApiError: 409 SCHEDULE_EXISTS (confirm the overwrite first),
   * 409 TERM_ARCHIVED, or 422 E3.1 with `data.missing`.
   */
  generate: async (confirmOverwrite: boolean) =>
    ((await api.schedule('POST', 'generate', { confirm_overwrite: confirmOverwrite })) as { summary: GenerateSummaryDto }).summary,
  /** Every term with its schedule status (Archives, 5.1). */
  terms: async () => ((await api.schedule('GET', 'terms')) as { terms: TermScheduleSummaryDto[] }).terms,
  validate: async () => (await api.schedule('GET', 'validate')) as { ok: boolean; violations: string[] },
}

// ---------- Problem Reports (flowchart 22) ----------

export type { OverrideWarning, ProblemItemDto as ProblemItem, ProblemsViewDto as ProblemsView, ResolveOptionsDto as ResolveOptions }

export interface AssignInput {
  exception_id?: string
  entry_id?: string
  mode: 'place' | 'join'
  days?: Day[]
  start?: string
  end?: string
  room_id?: string
  faculty_id?: string
  join_entry_id?: string
  /** Confirm Override on the Three-Button Warning Modal (E4.1). */
  confirm_override?: boolean
}

export const problemsApi = {
  view: async () => (await api.schedule('GET', 'problems')) as ProblemsViewDto,
  options: async (kind: 'exception' | 'entry', id: string) =>
    (await api.schedule('GET', `problems/options/${kind}/${encodeURIComponent(id)}`)) as ResolveOptionsDto,
  /** Rejects with ApiError 409 OVERRIDE_WARNINGS (`data.warnings`) until confirmed. */
  assign: async (input: AssignInput) => (await api.schedule('POST', 'problems/assign', input)) as { overridden: boolean; resolved: number },
  autoFill: async () =>
    (await api.schedule('POST', 'problems/auto-fill')) as { filledSlots: number; filledClasses: number; stillOpen: number },
  /** Rejects with ApiError 409 OPEN_PROBLEMS until `confirmOpen`. */
  finalize: async (confirmOpen: boolean) =>
    (await api.schedule('POST', 'problems/finalize', { confirm_open: confirmOpen })) as { finalizedAt: string; open: number },
}
