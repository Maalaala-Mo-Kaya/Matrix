import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import { ApiError, problemsApi } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { AlertTriangleIcon, Badge, Button, Card, CheckIcon, ConfirmDialog, Skeleton, SparkIcon, buttonClassName, useToast } from '@/shared/ui'
import { MasterScheduleView } from '@/widgets/master-schedule'
import { useProblemReport } from '../model/useProblemReport'
import { ProblemList } from './ProblemList'
import { ResolveModal, type ResolveTarget } from './ResolveModal'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * Problem Reports (flowchart 22): the Problem / Conflict Report, Auto-Fill
 * Unassigned Slots, manual resolve with Force Assign / Lock and the
 * Three-Button Warning Modal, Re-Generate and Finalize. An archived term is
 * shown read-only.
 */
export function ProblemReportsPage() {
  const term = useWorkspaceTerm()
  const report = useProblemReport()
  const toast = useToast()
  const navigate = useNavigate()
  const [target, setTarget] = useState<ResolveTarget | null>(null)
  const [filling, setFilling] = useState(false)
  const [finalizeOpen, setFinalizeOpen] = useState(false)
  const [finalizing, setFinalizing] = useState(false)

  const workspace = term.workspace
  const data = report.data
  const current = data !== null && data.problems.term?.id === workspace?.id ? data : null

  if (term.status === 'loading' || (report.status === 'loading' && !current)) {
    return (
      <div className="mx-auto max-w-7xl space-y-4" aria-busy="true">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    )
  }

  if (report.status === 'error' && !current) {
    return (
      <Notice title="The report could not load" body={report.message ?? 'Try again.'}>
        <Button onClick={report.reload}>Try again</Button>
      </Notice>
    )
  }

  if (!workspace || !current) {
    return (
      <Notice title="No academic term yet" body="Add a term in Configuration first.">
        <Link to="/configuration?tab=terms" className={buttonClassName('primary')}>
          Add a term
        </Link>
      </Notice>
    )
  }

  const { problems, schedule } = current
  if (!problems.hasSchedule) {
    return (
      <Notice title="No schedule to report on" body={`${workspace.label} has no generated schedule yet. Problems appear here after a generation.`}>
        <Link to="/generate" className={buttonClassName('primary')}>
          Go to Generate Schedule
        </Link>
      </Notice>
    )
  }

  const readOnly = term.readOnly
  const open = problems.items.length

  async function autoFill() {
    setFilling(true)
    try {
      const r = await problemsApi.autoFill()
      if (r.filledSlots > 0) {
        toast.success(`Auto-Fill finished: ${plural(r.filledSlots, 'slot')} filled${r.stillOpen > 0 ? `, ${r.stillOpen} still open` : ''}.`)
      } else {
        toast.info(`No qualified teacher is free for the ${plural(r.stillOpen, 'open slot')}. Their problems stay open.`)
      }
      report.reload()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setFilling(false)
    }
  }

  async function finalize() {
    setFinalizing(true)
    try {
      await problemsApi.finalize(true)
      setFinalizeOpen(false)
      toast.success(open > 0 ? `Schedule finalized with ${plural(open, 'open problem')}.` : 'Schedule finalized. It is ready for CSV download or archiving.')
      navigate('/archives')
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : errorMessage(error))
    } finally {
      setFinalizing(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 sm:space-y-6">
      <Card className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Workspace term</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-fg">{workspace.label}</h1>
            <TermStatusBadge term={workspace} />
            {problems.finalizedAt ? (
              <Badge tone="ok" icon={<CheckIcon width={12} height={12} />}>
                Finalized
              </Badge>
            ) : (
              <Badge tone="neutral">Draft</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">
            {plural(open, 'open problem')} · {plural(problems.unassignedSlots, 'slot')} without a teacher
            {problems.finalizedAt && ` · Finalized ${new Date(problems.finalizedAt).toLocaleString()}`}
          </p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => void autoFill()} loading={filling} disabled={problems.unassignedSlots === 0}>
              Auto-Fill Unassigned Slots{problems.unassignedSlots > 0 && ` (${problems.unassignedSlots})`}
            </Button>
            <Link to="/generate" state={{ confirmRegenerate: true }} className={buttonClassName('ghost')}>
              <SparkIcon width={16} height={16} aria-hidden="true" />
              Re-Generate
            </Link>
            <Button className="h-10" onClick={() => setFinalizeOpen(true)}>
              Finalize
            </Button>
          </div>
        )}
      </Card>

      {readOnly && (
        <Card role="status" className="flex items-start gap-3 p-4 text-sm">
          <AlertTriangleIcon width={18} height={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
          <p className="text-muted">This term is archived and read-only: the report can be viewed, but nothing can be changed.</p>
        </Card>
      )}

      <ProblemList items={problems.items} readOnly={readOnly} onResolve={(i) => setTarget(i.entryId ? { kind: 'entry', id: i.entryId } : { kind: 'exception', id: i.id })} />

      <MasterScheduleView
        title="Schedule grid"
        slots={schedule.slots}
        term={workspace}
        onSelectSlot={readOnly ? undefined : (s) => setTarget({ kind: 'entry', id: s.id })}
      />

      {target && (
        <ResolveModal
          key={`${target.kind}:${target.id}`}
          target={target}
          onClose={() => setTarget(null)}
          onSaved={(message) => {
            setTarget(null)
            toast.success(message)
            report.reload()
          }}
        />
      )}

      <ConfirmDialog
        open={finalizeOpen}
        title={open > 0 ? 'Finalize with open problems?' : 'Finalize the schedule?'}
        confirmLabel={open > 0 ? 'Finalize anyway' : 'Finalize'}
        cancelLabel="Back to the report"
        pending={finalizing}
        onConfirm={() => void finalize()}
        onCancel={() => setFinalizeOpen(false)}
      >
        {open > 0
          ? `${plural(open, 'problem is', 'problems are')} still open in ${workspace.label}. Finalize anyway? The schedule becomes ready for CSV download or archiving, and you can still fix it later.`
          : `Every problem of ${workspace.label} is resolved. The Master Schedule becomes ready for CSV download or archiving.`}
      </ConfirmDialog>
    </div>
  )
}

function Notice({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl">
      <Card className="flex flex-col items-center px-6 py-12 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
          <AlertTriangleIcon width={26} height={26} />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-fg">{title}</h1>
        <p className="mt-1 max-w-md text-sm text-muted">{body}</p>
        <div className="mt-6">{children}</div>
      </Card>
    </div>
  )
}
