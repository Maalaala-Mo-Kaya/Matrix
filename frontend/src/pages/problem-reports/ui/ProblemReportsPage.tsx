import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceTerm } from '@/entities/term'
import { ApiError, problemsApi, type AssignInput, type Day, type OverrideWarning, type ScheduleSlot } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { AlertTriangleIcon, Badge, Button, ConfirmDialog, PageHeader, RefreshIcon, Section, Skeleton, buttonClassName, useToast } from '@/shared/ui'
import { MasterScheduleView } from '@/widgets/master-schedule'
import { useProblemReport } from '../model/useProblemReport'
import { ProblemList } from './ProblemList'
import { OverrideWarningModal, ResolveModal, type ResolveTarget } from '@/features/schedule-override'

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
  const [pendingMove, setPendingMove] = useState<{ input: AssignInput; warnings: OverrideWarning[] } | null>(null)
  const [moving, setMoving] = useState(false)
  const [filling, setFilling] = useState(false)
  const [finalizeOpen, setFinalizeOpen] = useState(false)
  const [finalizing, setFinalizing] = useState(false)

  async function commitMove(input: AssignInput, confirmOverride: boolean) {
    setMoving(true)
    try {
      const result = await problemsApi.assign({ ...input, confirm_override: confirmOverride })
      setPendingMove(null)
      toast.success(result.overridden ? 'Override saved and locked.' : 'Class moved and saved as manual override.')
      report.reload()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'OVERRIDE_WARNINGS') {
        setPendingMove({ input, warnings: (error.data.warnings as OverrideWarning[]) ?? [] })
      } else {
        setPendingMove(null)
        toast.error(errorMessage(error))
      }
    } finally {
      setMoving(false)
    }
  }

  function handleMoveSlot(slot: ScheduleSlot, day: Day, start: string, end: string) {
    const input: AssignInput = {
      entry_id: slot.id,
      mode: 'place',
      days: [day],
      start,
      end,
      ...(slot.roomId ? { room_id: slot.roomId } : {}),
      ...(slot.facultyId ? { faculty_id: slot.facultyId } : {}),
    }
    void commitMove(input, false)
  }

  const workspace = term.workspace
  const data = report.data
  const current = data !== null && data.problems.term?.id === workspace?.id ? data : null

  if (term.status === 'loading' || (report.status === 'loading' && !current)) {
    return (
      <div className="mx-auto max-w-7xl space-y-4" aria-busy="true">
        <Skeleton className="h-20" />
        <Skeleton className="h-80" />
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
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Problem Reports"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {problems.finalizedAt ? <Badge tone="ok">Finalized</Badge> : <Badge tone="neutral">Draft</Badge>}
            <span>
              {workspace.label} · {plural(open, 'open problem')} · {plural(problems.unassignedSlots, 'slot')} without a teacher
              {problems.finalizedAt && ` · Finalized ${new Date(problems.finalizedAt).toLocaleString()}`}
            </span>
          </span>
        }
        actions={
          !readOnly && (
            <>
              <Button variant="secondary" onClick={() => void autoFill()} loading={filling} disabled={problems.unassignedSlots === 0}>
                Auto-Fill Unassigned Slots{problems.unassignedSlots > 0 && ` (${problems.unassignedSlots})`}
              </Button>
              <Link to="/generate" state={{ confirmRegenerate: true }} className={buttonClassName('secondary')}>
                <RefreshIcon width={16} height={16} aria-hidden="true" />
                Re-Generate
              </Link>
              <Button onClick={() => setFinalizeOpen(true)}>Finalize</Button>
            </>
          )
        }
      />

      <div className="space-y-6">
        {readOnly && (
          <Section role="status" className="flex items-start gap-3 p-4 text-sm">
            <AlertTriangleIcon width={18} height={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
            <p className="text-muted">This term is archived and read-only: the report can be viewed, but nothing can be changed.</p>
          </Section>
        )}

        <ProblemList items={problems.items} readOnly={readOnly} onResolve={(i) => setTarget(i.entryId ? { kind: 'entry', id: i.entryId } : { kind: 'exception', id: i.id })} />

        <MasterScheduleView
          title="Schedule grid"
          slots={schedule.slots}
          term={workspace}
          onSelectSlot={readOnly ? undefined : (s) => setTarget({ kind: 'entry', id: s.id })}
          onMoveSlot={readOnly ? undefined : handleMoveSlot}
        />
      </div>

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

      {pendingMove && (
        <OverrideWarningModal
          warnings={pendingMove.warnings}
          pending={moving}
          onConfirm={() => void commitMove(pendingMove.input, true)}
          onModify={() => {
            const entryId = pendingMove.input.entry_id
            setPendingMove(null)
            if (entryId) setTarget({ kind: 'entry', id: entryId })
          }}
          onCancel={() => setPendingMove(null)}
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
      <Section className="px-6 py-8">
        <h1 className="text-lg font-bold text-fg">{title}</h1>
        <p className="mt-1 max-w-xl text-base text-muted">{body}</p>
        <div className="mt-5">{children}</div>
      </Section>
    </div>
  )
}
