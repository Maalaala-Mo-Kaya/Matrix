import { Link } from 'react-router'
import { TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import { Badge, Button, PageHeader, Section, Skeleton, buttonClassName } from '@/shared/ui'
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
        <Skeleton className="h-20" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (!workspace || !current) {
    return (
      <div className="mx-auto max-w-3xl">
        <Section className="px-6 py-8">
          <h1 className="text-lg font-bold text-fg">{archive.status === 'error' ? 'Archives could not load' : 'Select a term'}</h1>
          <p className="mt-1 max-w-xl text-base text-muted">{archive.message ?? 'Add a term in Configuration, then generate its schedule.'}</p>
          <div className="mt-5">
            {archive.status === 'error' ? (
              <Button onClick={archive.reload}>Try again</Button>
            ) : (
              <Link to="/configuration?tab=terms" className={buttonClassName('primary')}>
                Add a term
              </Link>
            )}
          </div>
        </Section>
      </div>
    )
  }

  const { schedule, terms } = current
  const slots = schedule.slots

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Archives"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{workspace.label}</span>
            <TermStatusBadge term={workspace} />
            {schedule.finalizedAt && <Badge tone="ok">Finalized</Badge>}
            <span>
              {slots.length > 0
                ? `${slots.length} class meetings${schedule.openExceptions > 0 ? ` · ${schedule.openExceptions} open problems` : ''}`
                : 'No generated schedule for this term'}
            </span>
          </span>
        }
        actions={
          slots.length === 0 && !workspace.isArchived ? (
            <Link to="/generate" className={buttonClassName('secondary')}>
              Go to Generate Schedule
            </Link>
          ) : undefined
        }
      />

      <div className="space-y-6">
        <TermsCard terms={terms} />

        {slots.length > 0 ? (
          <ExportCard key={workspace.id} slots={slots} term={workspace} />
        ) : (
          <Section role="status" className="p-5 text-sm text-muted">
            No generated schedule found for {workspace.label}. Pick another term above{workspace.isArchived ? '' : ', or generate this one first'}.
          </Section>
        )}
      </div>
    </div>
  )
}
