import { Link } from 'react-router'
import type { ScheduleView } from '@/shared/api'
import { AlertTriangleIcon, ArchiveIcon, CheckIcon, Section, SectionHeader, buttonClassName } from '@/shared/ui'

/**
 * The Problem / Conflict Report panel (flowchart 20, 3.13 and D3.6): open
 * problems go to Problem Reports; none means the schedule is ready for CSV
 * download or archiving.
 */
export function ProblemsCard({ view }: { view: ScheduleView }) {
  if (view.openExceptions === 0) {
    return (
      <Section className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-bold text-fg">
            <CheckIcon width={18} height={18} className="text-ok" aria-hidden="true" />
            Conflict-free
          </h2>
          <p className="mt-0.5 text-sm text-muted">Every class was placed. The schedule is ready for CSV download or archiving.</p>
        </div>
        <Link to="/archives" className={buttonClassName('secondary')}>
          <ArchiveIcon width={16} height={16} aria-hidden="true" />
          Open Archives
        </Link>
      </Section>
    )
  }
  return (
    <Section aria-labelledby="problems-title" className="p-5 sm:p-6">
      <SectionHeader
        titleId="problems-title"
        title={
          <span className="inline-flex items-center gap-2">
            <AlertTriangleIcon width={18} height={18} className="text-warn" aria-hidden="true" />
            {view.openExceptions} open {view.openExceptions === 1 ? 'problem' : 'problems'}
          </span>
        }
        description="Classes the engine could not place, and slots vacated by departures."
        action={
          <Link to="/problems" className={buttonClassName('primary')}>
            Review in Problem Reports
          </Link>
        }
      />
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {view.exceptionsByReason.map((r) => (
          <li key={r.reason} className="flex items-center justify-between gap-3 py-2.5 text-base">
            <span className="text-fg">{r.reason}</span>
            <span className="font-semibold text-fg tabular-nums">{r.count}</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}
