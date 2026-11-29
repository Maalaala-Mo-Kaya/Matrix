import { Link } from 'react-router'
import { TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import type { DashboardSummary } from '@/shared/api'
import { ArchiveIcon, buttonClassName, Card, LockIcon, SlidersIcon, Skeleton, SparkIcon } from '@/shared/ui'

const SMALL = 'h-10! px-4! text-sm'

/** The workspace term and the next step for it (generate, review problems, or view the archive). */
export function TermOverviewCard({ summary }: { summary: DashboardSummary | null }) {
  const { workspace, status } = useWorkspaceTerm()

  if (status === 'loading') {
    return (
      <Card className="p-6">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-3 h-8 w-72 max-w-full" />
        <Skeleton className="mt-6 h-10 w-56" />
      </Card>
    )
  }

  if (!workspace) {
    return (
      <Card className="p-6 sm:p-7">
        <p className="text-sm font-medium text-accent">Getting started</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-fg">Create the first academic term</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Every schedule belongs to a term. Add one in Semester / Terms, then it becomes the workspace term here.
        </p>
        <Link to="/configuration?tab=terms" className={`${buttonClassName('primary')} ${SMALL} mt-5`}>
          Open Semester / Terms
        </Link>
      </Card>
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
    <Card className="relative h-full overflow-hidden p-6 sm:p-7">
      {/* Decorative brand band: royal blue with a red edge, echoing the school colours. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-48 sm:block">
        <div className="absolute -top-10 -right-10 h-48 w-48 rounded-full bg-accent-soft" />
        <div className="absolute top-20 right-10 h-16 w-16 rounded-full bg-brand-red-soft" />
      </div>

      <div className="relative">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-accent">Workspace term</p>
          <TermStatusBadge term={workspace} />
        </div>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-fg sm:text-[28px]">
          AY {workspace.academicYear} · {workspace.semesterName}
        </h2>
        <p className="mt-2 text-sm text-muted">{scheduleLine}</p>

        {workspace.isArchived ? (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <p className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">
              <LockIcon width={16} height={16} /> This term is archived, so it can be viewed and exported but not
              changed.
            </p>
            <Link to="/archives" className={`${buttonClassName('primary')} ${SMALL}`}>
              <ArchiveIcon width={16} height={16} /> Open in Archives
            </Link>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link to="/generate" className={`${buttonClassName('primary')} ${SMALL}`}>
              <SparkIcon width={16} height={16} />
              {slots === 0 ? 'Generate schedule' : 'View schedule'}
            </Link>
            {problems > 0 && (
              <Link to="/problems" className={`${buttonClassName('ghost')} ${SMALL}`}>
                Review {problems} problems
              </Link>
            )}
            <Link to="/configuration" className={`${buttonClassName('ghost')} ${SMALL}`}>
              <SlidersIcon width={16} height={16} /> Configuration
            </Link>
            {missing > 0 && (
              <span className="text-sm text-danger">
                {missing} setup {missing === 1 ? 'item is' : 'items are'} missing
              </span>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
