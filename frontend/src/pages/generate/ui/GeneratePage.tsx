import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceTerm } from '@/entities/term'
import { OverrideWarningModal, ResolveModal, type ResolveTarget } from '@/features/schedule-override'
import { ApiError, problemsApi, scheduleApi, type AssignInput, type Day, type GenerateSummary, type OverrideWarning, type ScheduleSlot, type SetupCheck } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { Button, CalendarIcon, ConfirmDialog, PageHeader, RefreshIcon, Section, Skeleton, Spinner, buttonClassName, useToast } from '@/shared/ui'
import { hasCapacityIssues } from '../model/capacityIssues'
import { useCapacity } from '../model/useCapacity'
import { useScheduleView } from '../model/useScheduleView'
import { MasterScheduleView } from '@/widgets/master-schedule'
import { CapacityCard } from './CapacityCard'
import { MissingSetupCard } from './MissingSetupCard'
import { ProblemsCard } from './ProblemsCard'

/** Set by Faculty Departure, Option B (connector OB), which already ran the Re-Generate. */
export interface GenerateLocationState {
  lastRun?: GenerateSummary
  /** Set by Re-Generate on Problem Reports (connector RG): opens the Overwrite Confirmation. */
  confirmRegenerate?: boolean
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * Generate Schedule tab (flowchart 18): archived terms go to Archives; a term
 * with no schedule offers Generate Master Schedule; an existing schedule
 * shows the Master Schedule with Re-Generate behind the Overwrite
 * Confirmation. Missing setup data halts the run with E3.1.
 */
export function GeneratePage() {
  const term = useWorkspaceTerm()
  const schedule = useScheduleView()
  const capacity = useCapacity()
  const toast = useToast()
  const location = useLocation()
  const [running, setRunning] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(() => (location.state as GenerateLocationState | null)?.confirmRegenerate === true)
  const [missing, setMissing] = useState<SetupCheck[] | null>(null)
  const [stopped, setStopped] = useState(false)
  const [target, setTarget] = useState<ResolveTarget | null>(null)
  const [pendingMove, setPendingMove] = useState<{ input: AssignInput; warnings: OverrideWarning[]; previous: ScheduleSlot } | null>(null)
  const [moving, setMoving] = useState(false)
  const [lastRun, setLastRun] = useState<{ version: number; summary: GenerateSummary } | null>(() => {
    const summary = (location.state as GenerateLocationState | null)?.lastRun
    return summary ? { version: term.version, summary } : null
  })

  async function commitMove(input: AssignInput, previous: ScheduleSlot, confirmOverride: boolean) {
    setMoving(true)
    try {
      const result = await problemsApi.assign({ ...input, confirm_override: confirmOverride })
      setPendingMove(null)
      toast.success(result.overridden ? 'Override saved and locked.' : 'Class moved and saved as manual override.')
      // Refresh slot IDs silently in the background (problems.assign replaces the row with a new UUID).
      schedule.reload()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'OVERRIDE_WARNINGS') {
        setPendingMove({ input, warnings: (error.data.warnings as OverrideWarning[]) ?? [], previous })
      } else {
        schedule.updateSlots((list) => list.map((item) => (item.id === previous.id ? previous : item)))
        setPendingMove(null)
        toast.error(errorMessage(error))
      }
    } finally {
      setMoving(false)
    }
  }

  function rollbackMove(previous: ScheduleSlot) {
    schedule.updateSlots((list) => list.map((item) => (item.id === previous.id ? previous : item)))
  }

  function handleMoveSlot(slot: ScheduleSlot, day: Day, start: string, end: string) {
    // UI-first: move the slot immediately in state, then persist in the background.
    schedule.updateSlots((list) =>
      list.map((item) => (item.id === slot.id ? { ...item, day, start, end, isLocked: true } : item)),
    )
    const input: AssignInput = {
      entry_id: slot.id,
      mode: 'place',
      days: [day],
      start,
      end,
      ...(slot.roomId ? { room_id: slot.roomId } : {}),
      ...(slot.facultyId ? { faculty_id: slot.facultyId } : {}),
    }
    void commitMove(input, slot, false)
  }

  async function generate(confirmOverwrite: boolean) {
    setRunning(true)
    setMissing(null)
    setStopped(false)
    try {
      const summary = await scheduleApi.generate(confirmOverwrite)
      setLastRun({ version: term.version, summary })
      setConfirmOpen(false)
      schedule.reload()
      capacity.reload()
    } catch (error) {
      setConfirmOpen(false)
      if (error instanceof ApiError && error.code === 'E3.1') setMissing((error.data.missing as SetupCheck[]) ?? [])
      else if (error instanceof ApiError && error.code === 'SCHEDULE_EXISTS') {
        schedule.reload()
        setConfirmOpen(true)
      } else toast.error(errorMessage(error))
    } finally {
      setRunning(false)
    }
  }

  const view = schedule.data
  const workspace = term.workspace
  const viewMatchesTerm = view !== null && view.term?.id === workspace?.id
  const slots = viewMatchesTerm ? view.slots : []
  const lockedCount = slots.filter((s) => s.isLocked).length
  const run = lastRun && lastRun.version === term.version ? lastRun.summary : null

  if (term.status === 'loading' || (schedule.status === 'loading' && !viewMatchesTerm)) {
    return (
      <div className="mx-auto max-w-7xl space-y-4" aria-busy="true">
        <Skeleton className="h-20" />
        <Skeleton className="h-96" />
      </div>
    )
  }

  if (!workspace) {
    return (
      <Notice title="No academic term yet" body="Add a term in Configuration first; generation works on the workspace term.">
        <Link to="/configuration?tab=terms" className={buttonClassName('primary')}>
          Add a term
        </Link>
      </Notice>
    )
  }

  // Archived terms are read-only: no Generate or Re-Generate (flowchart 18, note 1).
  if (term.readOnly) {
    return (
      <Notice
        title={`${workspace.label} is archived`}
        body="Archived terms are read-only, so they cannot be generated again. View the schedule and download its CSV files in Archives."
      >
        <Link to="/archives" className={buttonClassName('primary')}>
          Open Archives
        </Link>
      </Notice>
    )
  }

  const hasSchedule = slots.length > 0
  const summaryLine =
    hasSchedule && view?.generatedAt
      ? `${workspace.label} · ${plural(slots.length, 'class meeting')} · Last generated ${new Date(view.generatedAt).toLocaleString()}${view.finalizedAt ? ' · Finalized' : ''}`
      : `${workspace.label} · No schedule generated yet`

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Generate Schedule"
        description={summaryLine}
        actions={
          hasSchedule ? (
            <Button onClick={() => setConfirmOpen(true)} loading={running}>
              <RefreshIcon width={18} height={18} aria-hidden="true" />
              Re-Generate
            </Button>
          ) : missing ? undefined : (
            <Button onClick={() => void generate(false)} loading={running}>
              <CalendarIcon width={18} height={18} aria-hidden="true" />
              Generate Master Schedule
            </Button>
          )
        }
      />

      <div className="space-y-6">
        <div aria-live="polite" className="space-y-3 empty:hidden">
          {running && (
            <p className="flex items-center gap-3 text-base text-fg">
              <Spinner />
              Checking the setup data, then placing rooms, teachers and times…
            </p>
          )}
          {!running && run && (
            <p className="text-base">
              <span className="font-semibold text-fg">
                Generation complete: {plural(run.placedClasses, 'class', 'classes')} placed in {plural(run.slotCount, 'slot')}.
              </span>{' '}
              <span className="text-muted">
                {run.lockedKept > 0 && `${plural(run.lockedKept, 'locked slot')} kept. `}
                {run.newExceptions > 0 ? `${plural(run.newExceptions, 'problem')} logged for Problem Reports.` : 'No problems were logged.'}
              </span>
            </p>
          )}
          {stopped && <p className="text-base text-muted">Generation stays stopped. Open this tab again after completing the setup.</p>}
        </div>

        {missing && missing.length > 0 && (
          <MissingSetupCard
            missing={missing}
            onDismiss={() => {
              setMissing(null)
              setStopped(true)
            }}
          />
        )}

        {schedule.status === 'error' && (
          <Section role="alert" className="flex flex-wrap items-center justify-between gap-3 border-danger/30 p-4">
            <p className="text-sm text-danger">{schedule.message}</p>
            <Button variant="secondary" onClick={schedule.reload}>
              Try again
            </Button>
          </Section>
        )}

        {capacity.data && hasCapacityIssues(capacity.data) && <CapacityCard capacity={capacity.data} />}

        {hasSchedule && view ? (
          <>
            <ProblemsCard view={view} />
            <MasterScheduleView
              slots={slots}
              term={workspace}
              onSelectSlot={(slot) => setTarget({ kind: 'entry', id: slot.id })}
              onMoveSlot={handleMoveSlot}
            />
          </>
        ) : (
          !missing && (
            <Section className="px-6 py-10">
              <h2 className="text-lg font-bold text-fg">No schedule yet for this term</h2>
              <p className="mt-1 max-w-xl text-base text-muted">
                Generate the Master Schedule. The setup data is checked first, then every configured block gets its rooms, teachers and times.
              </p>
            </Section>
          )
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Overwrite Confirmation"
        confirmLabel="Re-Generate"
        pending={running}
        onConfirm={() => void generate(true)}
        onCancel={() => setConfirmOpen(false)}
      >
        Rebuild the schedule of {workspace.label}? The automated slots and the open problems are cleared and placed again.{' '}
        {lockedCount > 0 ? `${plural(lockedCount, 'locked manual fix', 'locked manual fixes')} will be kept.` : 'There are no locked manual fixes to keep.'}{' '}
        Faculty Departure problems stay open.
      </ConfirmDialog>

      {target && (
        <ResolveModal
          key={`${target.kind}:${target.id}`}
          target={target}
          onClose={() => setTarget(null)}
          onSaved={(message) => {
            setTarget(null)
            toast.success(message)
            schedule.reload()
          }}
        />
      )}

      {pendingMove && (
        <OverrideWarningModal
          warnings={pendingMove.warnings}
          pending={moving}
          onConfirm={() => void commitMove(pendingMove.input, pendingMove.previous, true)}
          onModify={() => {
            const { input, previous } = pendingMove
            rollbackMove(previous)
            setPendingMove(null)
            if (input.entry_id) setTarget({ kind: 'entry', id: input.entry_id })
          }}
          onCancel={() => {
            rollbackMove(pendingMove.previous)
            setPendingMove(null)
          }}
        />
      )}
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
