import { useState } from 'react'
import { termsArchivedBy, TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import type { TermScheduleSummary } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { Badge, Section, SectionHeader, ConfirmDialog, DataTable, RowButton, useToast, type Column } from '@/shared/ui'

/**
 * Flowchart 23, 5.1: the active term and the past archived terms. "View"
 * makes a term the workspace term, as the global term bar does; when that
 * would archive older terms, it asks first.
 */
export function TermsCard({ terms }: { terms: TermScheduleSummary[] }) {
  const workspaceTerm = useWorkspaceTerm()
  const toast = useToast()
  const [pending, setPending] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<TermScheduleSummary | null>(null)

  async function open(summary: TermScheduleSummary) {
    setPending(summary.term.id)
    try {
      const archived = await workspaceTerm.select(summary.term.id)
      setConfirm(null)
      toast.success(archived > 0 ? `${summary.term.label} is the workspace term. ${archived} older terms were archived.` : `Viewing ${summary.term.label}.`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(null)
    }
  }

  function view(summary: TermScheduleSummary) {
    const willArchive = termsArchivedBy(summary.term, workspaceTerm.terms, workspaceTerm.workspace)
    if (willArchive.length > 0) setConfirm(summary)
    else void open(summary)
  }

  const columns: Column<TermScheduleSummary>[] = [
    {
      key: 'term',
      header: 'Term',
      render: (s) => (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-fg">{s.term.label}</span>
          <TermStatusBadge term={s.term} />
          {s.term.id === workspaceTerm.workspace?.id && <Badge tone="accent">Viewing</Badge>}
        </span>
      ),
    },
    {
      key: 'schedule',
      header: 'Schedule',
      render: (s) =>
        s.slotCount > 0 ? (
          <span>
            {s.slotCount} class meetings
            {s.generatedAt && <span className="block text-sm text-muted">Generated {new Date(s.generatedAt).toLocaleDateString()}</span>}
          </span>
        ) : (
          <span className="text-muted">No schedule</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      hideOnMobile: true,
      render: (s) =>
        s.slotCount === 0 ? (
          <span className="text-muted">—</span>
        ) : s.finalizedAt ? (
          <Badge tone="ok">Finalized</Badge>
        ) : s.openExceptions > 0 ? (
          <Badge tone="warn">{s.openExceptions} open problems</Badge>
        ) : (
          <Badge tone="neutral">Draft</Badge>
        ),
    },
  ]

  const willArchive = confirm ? termsArchivedBy(confirm.term, workspaceTerm.terms, workspaceTerm.workspace) : []

  return (
    <Section aria-labelledby="terms-title" className="p-5 sm:p-6">
      <SectionHeader titleId="terms-title" title="Terms" description="The active term and past archived terms. Archived terms are read-only." />
      <div className="mt-5">
        <DataTable
          columns={columns}
          rows={terms}
          rowKey={(s) => s.term.id}
          caption="Terms and their schedules"
          empty="No terms yet."
          actions={(s) =>
            s.term.id === workspaceTerm.workspace?.id ? null : (
              <RowButton onClick={() => view(s)} disabled={pending !== null} label={`View ${s.term.label}`}>
                View
              </RowButton>
            )
          }
        />
      </div>

      <ConfirmDialog
        open={confirm !== null}
        title="Switch to a newer term?"
        confirmLabel="Switch and archive"
        pending={pending !== null}
        onConfirm={() => confirm && void open(confirm)}
        onCancel={() => setConfirm(null)}
      >
        {confirm?.term.label} is newer than the current workspace term, so {willArchive.map((t) => t.label).join(', ')} will be archived and become
        read-only.
      </ConfirmDialog>
    </Section>
  )
}
