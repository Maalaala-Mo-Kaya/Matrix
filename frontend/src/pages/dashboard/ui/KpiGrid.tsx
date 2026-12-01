import { Link } from 'react-router'
import type { DashboardSummary, KpiKey } from '@/shared/api'
import { configLinkForKpi } from '@/shared/config'
import { Section, Skeleton } from '@/shared/ui'

/** The eight KPI figures of flowchart 03, in its order. */
const KPIS: { key: KpiKey; label: string; activeNoun: string }[] = [
  { key: 'faculties', label: 'Faculties', activeNoun: 'active' },
  { key: 'buildings', label: 'Buildings', activeNoun: 'in use' },
  { key: 'subjects', label: 'Subjects', activeNoun: 'active' },
  { key: 'rooms', label: 'Rooms', activeNoun: 'active' },
  { key: 'programs', label: 'Programs', activeNoun: 'SHS, College, TESDA' },
  { key: 'departments', label: 'Departments', activeNoun: 'active' },
  { key: 'courses', label: 'Courses', activeNoun: 'active' },
  { key: 'blocks', label: 'Blocks', activeNoun: 'active' },
]

/** A typographic 4x2 grid: big figures divided by hairlines on one surface, no per-figure cards. */
export function KpiGrid({ summary }: { summary: DashboardSummary | null }) {
  return (
    <Section aria-labelledby="kpi-heading" className="overflow-hidden">
      <h2 id="kpi-heading" className="sr-only">
        Record counts
      </h2>
      <ul className="-mr-px -mb-px grid grid-cols-2 lg:grid-cols-4">
        {KPIS.map(({ key, label, activeNoun }) => {
          const total = summary?.counts[key]
          const active = summary?.activeCounts[key]
          const caption = key === 'programs' ? activeNoun : active === undefined ? '' : `${active} ${activeNoun}`
          return (
            <li key={key} className="border-r border-b border-line">
              <Link
                to={configLinkForKpi(key)}
                className="flex h-full flex-col px-5 py-5 transition-colors duration-200 hover:bg-surface-2 sm:px-6"
              >
                <span className="text-sm font-medium text-muted">{label}</span>
                {total === undefined ? (
                  <Skeleton className="mt-1 h-9 w-14" />
                ) : (
                  <span className="mt-0.5 font-display text-figure leading-9 font-bold text-fg tabular-nums">{total}</span>
                )}
                <span className="mt-1 truncate text-sm text-muted">{caption || ' '}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
