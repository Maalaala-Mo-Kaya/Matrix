import { Link } from 'react-router'
import { TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import type { DashboardSummary } from '@/shared/api'
import { ArchiveIcon, buttonClassName, CalendarIcon, LockIcon, Section, SectionHeader, Skeleton, SlidersIcon } from '@/shared/ui'

/** The workspace term and the next step for it (generate, review problems, or view the archive). */
export function TermOverviewCard({ summary }: { summary: DashboardSummary | null }) {
  const { workspace, status } = useWorkspaceTerm()

  if (status === 'loading') {
    return (
      <Section className="p-5 sm:p-6" aria-busy="true">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="mt-4 h-20 w-full max-w-xl" />
      </Section>
    )
  }

  if (!workspace) {
    return (
      <Section aria-labelledby="overview-title" className="p-5 sm:p-6">
        <SectionHeader
          titleId="overview-title"
          title="Create the first academic term"
          description="Every schedule belongs to a term. Add one in Semester / Terms, then it becomes the workspace term here."
        />
        <Link to="/configuration?tab=terms" className={`${buttonClassName('primary')} mt-5`}>
          Open Semester / Terms
        </Link>
      </Section>
    )
  }

  const slots = summary?.schedule.slotCount ?? 0
  const problems = summary?.schedule.openExceptions ?? 0
  const missing = summary?.setup.filter((c) => !c.ok).length ?? 0
  const scheduleLine = !summary
    ? 'Checking the schedule…'
    : slots === 0
      ? 'No master schedule yet for this term.'
      : `${slots} scheduled slots${problems > 0 ? ` · ${problems} open problems` : ' · no open problems'}`

  return (
    <Section aria-labelledby="overview-title" className="p-5 sm:p-6">
      <SectionHeader titleId="overview-title" title="Term overview" />
      <dl className="mt-4 grid gap-x-8 gap-y-3 text-base sm:grid-cols-[8rem_minmax(0,1fr)]">
        <dt className="text-muted">Status</dt>
        <dd className="text-fg">
          <TermStatusBadge term={workspace} />
        </dd>
        <dt className="text-muted">Schedule</dt>
        <dd className="text-fg">{scheduleLine}</dd>
        {summary && !workspace.isArchived && (
          <>
            <dt className="text-muted">Setup</dt>
            <dd className={missing > 0 ? 'text-danger' : 'text-fg'}>
              {missing > 0 ? `${missing} setup ${missing === 1 ? 'item is' : 'items are'} missing` : 'All setup items are in place'}
            </dd>
          </>
        )}
      </dl>

      {workspace.isArchived ? (
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <p className="flex items-center gap-2 text-sm text-muted">
            <LockIcon width={16} height={16} /> This term is archived, so it can be viewed and exported but not changed.
          </p>
          <Link to="/archives" className={buttonClassName('primary')}>
            <ArchiveIcon width={16} height={16} /> Open in Archives
          </Link>
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <Link to="/generate" className={buttonClassName('primary')}>
            <CalendarIcon width={16} height={16} />
            {slots === 0 ? 'Generate schedule' : 'View schedule'}
          </Link>
          {problems > 0 && (
            <Link to="/problems" className={buttonClassName('secondary')}>
              Review {problems} problems
            </Link>
          )}
          <Link to="/configuration" className={buttonClassName('secondary')}>
            <SlidersIcon width={16} height={16} /> Configuration
          </Link>
        </div>
      )}
    </Section>
  )
}
