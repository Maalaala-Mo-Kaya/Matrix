import { Link } from 'react-router'
import type { ScheduleView } from '@/shared/api'
import { AlertTriangleIcon, ArchiveIcon, Card, CardHeader, CheckIcon, buttonClassName } from '@/shared/ui'

/**
 * The Problem / Conflict Report panel (flowchart 20, 3.13 and D3.6): open
 * problems go to Problem Reports; none means the schedule is ready for CSV
 * download or archiving.
 */
export function ProblemsCard({ view }: { view: ScheduleView }) {
  if (view.openExceptions === 0) {
    return (
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ok-soft text-ok">
            <CheckIcon width={20} height={20} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-fg">Conflict-free</h2>
            <p className="mt-0.5 text-sm text-muted">Every class was placed. The schedule is ready for CSV download or archiving.</p>
            <Link to="/archives" className={`${buttonClassName('ghost')} mt-3`}>
              <ArchiveIcon width={16} height={16} aria-hidden="true" />
              Open Archives
            </Link>
          </div>
        </div>
      </Card>
    )
  }
  return (
    <Card aria-labelledby="problems-title" className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center">
      <div className="min-w-0 lg:w-72 lg:shrink-0">
        <CardHeader
          titleId="problems-title"
          title={
            <span className="inline-flex items-center gap-2">
              <AlertTriangleIcon width={18} height={18} className="text-warn" aria-hidden="true" />
              {view.openExceptions} open {view.openExceptions === 1 ? 'problem' : 'problems'}
            </span>
          }
          description="Classes the engine could not place, and slots vacated by departures."
        />
      </div>
      <ul className="flex flex-1 flex-wrap gap-2">
        {view.exceptionsByReason.map((r) => (
          <li key={r.reason} className="flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-2 text-sm">
            <span className="text-fg">{r.reason}</span>
            <span className="font-semibold text-fg tabular-nums">{r.count}</span>
          </li>
        ))}
      </ul>
      <Link to="/problems" className={`${buttonClassName('primary')} h-10 shrink-0`}>
        Review in Problem Reports
      </Link>
    </Card>
  )
}
