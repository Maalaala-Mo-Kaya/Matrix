import type { KpiKey, SetupCheckKey } from '@/shared/api'

/**
 * Configuration tab that manages each record type (flowchart 04: the nine
 * tabs). Programs are set on Courses; blocks and curriculum live with
 * Courses & Blocks and Subjects & Units.
 */
const TAB_BY_KPI: Record<KpiKey, string> = {
  faculties: 'faculties',
  buildings: 'buildings',
  subjects: 'subjects',
  rooms: 'rooms',
  programs: 'courses',
  departments: 'departments',
  courses: 'courses',
  blocks: 'courses',
}

const TAB_BY_CHECK: Record<SetupCheckKey, string> = {
  term: 'terms',
  buildings: 'buildings',
  rooms: 'rooms',
  departments: 'departments',
  blocks: 'courses',
  subjects: 'subjects',
  curriculum: 'subjects',
  faculties: 'faculties',
}

export const configLinkForKpi = (key: KpiKey) => `/configuration?tab=${TAB_BY_KPI[key]}`
export const configLinkForCheck = (key: SetupCheckKey) => `/configuration?tab=${TAB_BY_CHECK[key]}`
