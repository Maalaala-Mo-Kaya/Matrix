import { Button, Card } from '@/shared/ui'
import { useDashboardSummary } from '../model/useDashboardSummary'
import { BlocksPerCourseCard } from './BlocksPerCourseCard'
import { KpiGrid } from './KpiGrid'
import { ReadinessCard } from './ReadinessCard'
import { SetupChecklistCard } from './SetupChecklistCard'
import { TermOverviewCard } from './TermOverviewCard'

/**
 * The Main Dashboard Hub (flowchart 03, step 1.5): the workspace term, the
 * eight KPI cards, blocks per course, and the generation prerequisites.
 */
export function DashboardPage() {
  const summary = useDashboardSummary()
  const data = summary.data

  return (
    <div className="mx-auto max-w-7xl space-y-4 sm:space-y-6">
      {summary.status === 'error' && (
        <Card role="alert" className="flex flex-wrap items-center justify-between gap-3 border-danger/30 p-4">
          <p className="text-sm text-danger">{summary.message}</p>
          <Button variant="ghost" onClick={summary.retry}>
            Try again
          </Button>
        </Card>
      )}

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TermOverviewCard summary={data} />
        </div>
        <ReadinessCard summary={data} />
      </div>

      <KpiGrid summary={data} />

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <BlocksPerCourseCard summary={data} />
        </div>
        <SetupChecklistCard summary={data} />
      </div>
    </div>
  )
}
