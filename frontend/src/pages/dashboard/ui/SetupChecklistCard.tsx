import { Link } from 'react-router'
import type { DashboardSummary, SetupCheck } from '@/shared/api'
import { AlertTriangleIcon, Card, CardHeader, CheckIcon, ChevronRightIcon, CircleXIcon, Skeleton } from '@/shared/ui'
import { configLinkForCheck } from '@/shared/config'

function CheckMark({ check }: { check: SetupCheck }) {
  if (!check.ok) {
    return (
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-red-soft text-danger">
        <CircleXIcon width={16} height={16} />
        <span className="sr-only">Missing</span>
      </span>
    )
  }
  if (check.warning) {
    return (
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-warn-soft text-warn">
        <AlertTriangleIcon width={16} height={16} />
        <span className="sr-only">Ready, needs attention</span>
      </span>
    )
  }
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ok-soft text-ok">
      <CheckIcon width={16} height={16} />
      <span className="sr-only">Ready</span>
    </span>
  )
}

/**
 * The prerequisites that Generate Schedule checks before it runs (flowchart
 * 18, D3.3), so missing setup is visible before the admin gets there.
 */
export function SetupChecklistCard({ summary }: { summary: DashboardSummary | null }) {
  return (
    <Card aria-labelledby="setup-title" className="p-5 sm:p-6">
      <CardHeader
        titleId="setup-title"
        title="Setup checklist"
        description="What Generate Schedule needs for this term"
      />
      <ul className="mt-4 divide-y divide-line">
        {summary
          ? summary.setup.map((check) => (
              <li key={check.key}>
                <Link
                  to={configLinkForCheck(check.key)}
                  className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-surface-2"
                >
                  <CheckMark check={check} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-fg">{check.label}</span>
                    <span
                      className={`block truncate text-xs ${!check.ok ? 'text-danger' : check.warning ? 'text-warn' : 'text-muted'}`}
                    >
                      {check.detail}
                    </span>
                  </span>
                  <ChevronRightIcon width={16} height={16} className="shrink-0 text-muted group-hover:text-fg" />
                </Link>
              </li>
            ))
          : Array.from({ length: 8 }, (_, i) => (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="h-8 flex-1" />
              </li>
            ))}
      </ul>
    </Card>
  )
}
