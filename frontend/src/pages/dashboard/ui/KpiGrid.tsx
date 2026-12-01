import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { DashboardSummary, KpiKey } from '@/shared/api'
import {
  BookIcon,
  BoxesIcon,
  BuildingIcon,
  ChevronRightIcon,
  DoorIcon,
  GraduationIcon,
  LayersIcon,
  NetworkIcon,
  Skeleton,
  UsersIcon,
} from '@/shared/ui'
import { configLinkForKpi } from '@/shared/config'

/** The eight KPI cards of flowchart 03, in its order. */
const KPIS: { key: KpiKey; label: string; icon: ReactNode; activeNoun: string }[] = [
  { key: 'faculties', label: 'Faculties', icon: <UsersIcon />, activeNoun: 'active' },
  { key: 'buildings', label: 'Buildings', icon: <BuildingIcon />, activeNoun: 'in use' },
  { key: 'subjects', label: 'Subjects', icon: <BookIcon />, activeNoun: 'active' },
  { key: 'rooms', label: 'Rooms', icon: <DoorIcon />, activeNoun: 'active' },
  { key: 'programs', label: 'Programs', icon: <GraduationIcon />, activeNoun: 'SHS, College, TESDA' },
  { key: 'departments', label: 'Departments', icon: <NetworkIcon />, activeNoun: 'active' },
  { key: 'courses', label: 'Courses', icon: <LayersIcon />, activeNoun: 'active' },
  { key: 'blocks', label: 'Blocks', icon: <BoxesIcon />, activeNoun: 'active' },
]

export function KpiGrid({ summary }: { summary: DashboardSummary | null }) {
  return (
    <section aria-labelledby="kpi-heading">
      <h2 id="kpi-heading" className="sr-only">
        Record counts
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {KPIS.map(({ key, label, icon, activeNoun }) => {
          const total = summary?.counts[key]
          const active = summary?.activeCounts[key]
          const caption =
            key === 'programs' ? activeNoun : active === undefined ? '' : `${active} ${activeNoun}`
          return (
            <li key={key}>
              <Link
                to={configLinkForKpi(key)}
                className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:border-accent/40 sm:p-5"
              >
                <span className="flex items-center justify-between">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent">{icon}</span>
                  <ChevronRightIcon
                    width={16}
                    height={16}
                    className="text-muted opacity-0 transition group-hover:opacity-100"
                  />
                </span>
                <span className="mt-4 text-sm font-medium text-muted">{label}</span>
                {total === undefined ? (
                  <Skeleton className="mt-1 h-8 w-14" />
                ) : (
                  <span className="mt-0.5 font-display text-[28px] leading-9 font-bold tracking-tight text-fg tabular-nums">
                    {total}
                  </span>
                )}
                <span className="mt-1 truncate text-xs text-muted">{caption || ' '}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
