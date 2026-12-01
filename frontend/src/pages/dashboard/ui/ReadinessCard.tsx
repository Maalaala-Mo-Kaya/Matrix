import { Link } from 'react-router'
import { useWorkspaceTerm } from '@/entities/term'
import type { DashboardSummary, SetupCheck } from '@/shared/api'
import { configLinkForCheck } from '@/shared/config'
import { AlertTriangleIcon, CheckIcon, ChevronRightIcon, CircleXIcon, Section, SectionHeader, Skeleton } from '@/shared/ui'

function CheckMark({ check }: { check: SetupCheck }) {
  if (!check.ok) {
    return (
      <span className="shrink-0 text-danger">
        <CircleXIcon width={18} height={18} />
        <span className="sr-only">Missing</span>
      </span>
    )
  }
  if (check.warning) {
    return (
      <span className="shrink-0 text-warn">
        <AlertTriangleIcon width={18} height={18} />
        <span className="sr-only">Ready, needs attention</span>
      </span>
    )
  }
  return (
    <span className="shrink-0 text-ok">
      <CheckIcon width={18} height={18} />
      <span className="sr-only">Ready</span>
    </span>
  )
}

/**
 * How many of the D3.3 prerequisites are ready, then the checklist that
 * Generate Schedule runs (flowchart 18), so missing setup shows early.
 */
export function ReadinessCard({ summary }: { summary: DashboardSummary | null }) {
  const { readOnly } = useWorkspaceTerm()
  const checks = summary?.setup ?? []
  const ready = checks.filter((c) => c.ok).length
  const warnings = checks.filter((c) => c.ok && c.warning).length
  const total = checks.length || 8
  const complete = summary !== null && ready === total

  const note = !summary
    ? ''
    : readOnly
      ? 'Archived terms are read-only, so they cannot be generated again.'
      : warnings > 0
        ? `${warnings} ${warnings === 1 ? 'item needs' : 'items need'} attention, but won't block generation.`
        : complete
          ? 'All prerequisite data is in place.'
          : 'Open the checklist items below to finish the setup.'

  return (
    <Section aria-labelledby="readiness-title" className="p-5 sm:p-6">
      <SectionHeader titleId="readiness-title" title="Schedule readiness" description="Setup data for generation" />

      <div className="mt-5">
        {summary ? (
          <p className="text-base font-semibold text-fg tabular-nums">
            {ready} of {total} ready
            <span className="ml-2 font-normal text-muted">
              {readOnly ? 'Archived term' : complete ? 'Ready to generate' : `${total - ready} missing before generating`}
            </span>
          </p>
        ) : (
          <Skeleton className="h-5 w-48" />
        )}
        <div
          role="img"
          aria-label={`${ready} of ${total} ready`}
          className="mt-3 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-2 rounded-sm ${summary && i < ready ? (complete ? 'bg-ok' : 'bg-accent') : 'bg-surface-2'}`} />
          ))}
        </div>
        {note && <p className="mt-2 text-sm text-muted">{note}</p>}
      </div>

      <h3 id="setup-title" className="mt-6 border-t border-line pt-5 text-base font-semibold text-fg">
        Setup checklist
      </h3>
      <p className="text-sm text-muted">What Generate Schedule needs for this term</p>
      <ul aria-labelledby="setup-title" className="mt-2 grid sm:grid-cols-2 sm:gap-x-8">
        {summary
          ? summary.setup.map((check) => (
              <li key={check.key} className="border-b border-line last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
                <Link
                  to={configLinkForCheck(check.key)}
                  className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors duration-200 hover:bg-surface-2"
                >
                  <CheckMark check={check} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium text-fg">{check.label}</span>
                    <span className={`block truncate text-sm ${!check.ok ? 'text-danger' : check.warning ? 'text-warn' : 'text-muted'}`}>
                      {check.detail}
                    </span>
                  </span>
                  <ChevronRightIcon width={16} height={16} className="shrink-0 text-muted group-hover:text-fg" />
                </Link>
              </li>
            ))
          : Array.from({ length: 8 }, (_, i) => (
              <li key={i} className="py-2.5">
                <Skeleton className="h-9 w-full" />
              </li>
            ))}
      </ul>
    </Section>
  )
}
