import { useWorkspaceTerm } from '@/entities/term'
import { Button, PageHeader, Section } from '@/shared/ui'
import { useDashboardSummary } from '../model/useDashboardSummary'
import { BlocksPerCourseCard } from './BlocksPerCourseCard'
import { KpiGrid } from './KpiGrid'
import { ReadinessCard } from './ReadinessCard'
import { TermOverviewCard } from './TermOverviewCard'

/**
 * The Main Dashboard Hub (flowchart 03, step 1.5): the workspace term, the
 * eight KPI counts, blocks per course, and the generation prerequisites.
 */
export function DashboardPage() {
  const summary = useDashboardSummary()
  const { workspace } = useWorkspaceTerm()
  const data = summary.data

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title={workspace ? `AY ${workspace.academicYear} · ${workspace.semesterName}` : 'Dashboard'}
        description="Readiness, setup and counts for this term."
      />
      <div className="space-y-6">
        {summary.status === 'error' && (
          <Section role="alert" className="flex flex-wrap items-center justify-between gap-3 border-danger/30 p-4">
            <p className="text-sm text-danger">{summary.message}</p>
            <Button variant="secondary" onClick={summary.retry}>
              Try again
            </Button>
          </Section>
        )}
        <TermOverviewCard summary={data} />
        <ReadinessCard summary={data} />
        <KpiGrid summary={data} />
        <BlocksPerCourseCard summary={data} />
      </div>
    </div>
  )
}
