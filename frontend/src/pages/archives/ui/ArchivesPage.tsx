import { Link } from 'react-router'
import { TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import { ArchiveIcon, Badge, Button, Card, Skeleton, buttonClassName } from '@/shared/ui'
import { useArchive } from '../model/useArchive'
import { ExportCard } from './ExportCard'
import { TermsCard } from './TermsCard'

/**
 * Archives (flowchart 23): browse the terms, preview the workspace term's
 * schedule read-only, and export the four term-stamped CSV types. It only
 * browses and exports; terms are archived automatically when a newer term is
 * selected.
 */
export function ArchivesPage() {
  const term = useWorkspaceTerm()
  const archive = useArchive()
  const workspace = term.workspace
  const data = archive.data
  const current = data !== null && data.schedule.term?.id === workspace?.id ? data : null

  if (term.status === 'loading' || (archive.status === 'loading' && !current)) {
    return (
      <div className="mx-auto max-w-7xl space-y-4" aria-busy="true">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    )
  }

  if (!workspace || !current) {
    return (
      <div className="mx-auto max-w-3xl">
        <Card className="flex flex-col items-center px-6 py-12 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
            <ArchiveIcon width={26} height={26} />
          </span>
          <h1 className="mt-4 text-lg font-semibold text-fg">{archive.status === 'error' ? 'Archives could not load' : 'Select a term'}</h1>
          <p className="mt-1 max-w-md text-sm text-muted">{archive.message ?? 'Add a term in Configuration, then generate its schedule.'}</p>
          <div className="mt-6">
            {archive.status === 'error' ? (
              <Button onClick={archive.reload}>Try again</Button>
            ) : (
              <Link to="/configuration?tab=terms" className={buttonClassName('primary')}>
                Add a term
              </Link>
            )}
          </div>
        </Card>
      </div>
    )
  }

  const { schedule, terms } = current
  const slots = schedule.slots

  return (
    <div className="mx-auto max-w-7xl space-y-4 sm:space-y-6">
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Workspace term</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-fg">{workspace.label}</h1>
            <TermStatusBadge term={workspace} />
            {schedule.finalizedAt && <Badge tone="ok">Finalized</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted">
            {slots.length > 0
              ? `${slots.length} class meetings${schedule.openExceptions > 0 ? ` · ${schedule.openExceptions} open problems` : ''}`
              : 'No generated schedule for this term'}
          </p>
        </div>
        {slots.length === 0 && !workspace.isArchived && (
          <Link to="/generate" className={`${buttonClassName('ghost')} shrink-0`}>
            Go to Generate Schedule
          </Link>
        )}
      </Card>

      {slots.length > 0 ? (
        <ExportCard key={workspace.id} slots={slots} term={workspace} />
      ) : (
        <Card role="status" className="p-5 text-sm text-muted">
          No generated schedule found for {workspace.label} (E5.1). Pick another term below{workspace.isArchived ? '' : ', or generate this one first'}.
        </Card>
      )}

      <TermsCard terms={terms} />
    </div>
  )
}
