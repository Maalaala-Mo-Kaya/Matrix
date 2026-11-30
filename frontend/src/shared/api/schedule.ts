// Typed client for the Generate Schedule API (/api/schedule/*). DTOs are
// shared with the mock server for now (type-only imports, erased from the build).
import type { GenerateSummaryDto, ScheduleSlotDto, ScheduleViewDto } from '../../../mock-server/schedule.ts'
import type { SetupCheckDto } from '../../../mock-server/school.ts'
import { api } from './index'

export type { GenerateSummaryDto as GenerateSummary, ScheduleSlotDto as ScheduleSlot, ScheduleViewDto as ScheduleView }
export type { SessionType } from '../../../mock-server/school.ts'

export const scheduleApi = {
  view: async () => (await api.schedule('GET', '')) as ScheduleViewDto,
  prerequisites: async () => ((await api.schedule('GET', 'prerequisites')) as { missing: SetupCheckDto[] }).missing,
  /**
   * Rejects with ApiError: 409 SCHEDULE_EXISTS (confirm the overwrite first),
   * 409 TERM_ARCHIVED, or 422 E3.1 with `data.missing`.
   */
  generate: async (confirmOverwrite: boolean) =>
    ((await api.schedule('POST', 'generate', { confirm_overwrite: confirmOverwrite })) as { summary: GenerateSummaryDto }).summary,
  validate: async () => (await api.schedule('GET', 'validate')) as { ok: boolean; violations: string[] },
}
