import { useWorkspaceTerm } from '@/entities/term'
import type { DashboardSummary } from '@/shared/api'
import { Card, CardHeader, Skeleton } from '@/shared/ui'

const RADIUS = 42
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** Ring showing how many of the D3.3 prerequisites are ready. */
export function ReadinessCard({ summary }: { summary: DashboardSummary | null }) {
  const { readOnly } = useWorkspaceTerm()
  const checks = summary?.setup ?? []
  const ready = checks.filter((c) => c.ok).length
  const warnings = checks.filter((c) => c.ok && c.warning).length
  const total = checks.length || 8
  const share = ready / total
  const complete = summary !== null && ready === total

  return (
    <Card aria-labelledby="readiness-title" className="flex flex-col p-5 sm:p-6">
      <CardHeader titleId="readiness-title" title="Schedule readiness" description="Setup data for generation" />
      <div className="mt-4 flex flex-1 items-center gap-5">
        {summary ? (
          <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0 -rotate-90" role="img" aria-label={`${ready} of ${total} ready`}>
            <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--surface-2)" strokeWidth="10" />
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke={complete ? 'var(--ok)' : 'var(--accent-solid)'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${CIRCUMFERENCE * share} ${CIRCUMFERENCE}`}
              className="transition-[stroke-dasharray] duration-700"
            />
            <text
              x="50"
              y="50"
              textAnchor="middle"
              dominantBaseline="central"
              transform="rotate(90 50 50)"
              className="fill-fg text-[22px] font-bold"
            >
              {ready}/{total}
            </text>
          </svg>
        ) : (
          <Skeleton className="h-28 w-28 shrink-0 rounded-full" />
        )}
        <div className="min-w-0 text-sm">
          {summary ? (
            <>
              <p className="font-semibold text-fg">
                {readOnly ? 'Archived term' : complete ? 'Ready to generate' : `${total - ready} missing before generating`}
              </p>
              <p className="mt-1 text-muted">
                {readOnly
                  ? 'Archived terms are read-only, so they cannot be generated again.'
                  : warnings > 0
                  ? `${warnings} ${warnings === 1 ? 'item needs' : 'items need'} attention, but won't block generation.`
                  : complete
                    ? 'All prerequisite data is in place.'
                    : 'Open the checklist items below to finish the setup.'}
              </p>
            </>
          ) : (
            <>
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-2 h-10 w-44" />
            </>
          )}
        </div>
      </div>
    </Card>
  )
}
