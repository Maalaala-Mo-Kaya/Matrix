import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import { ApiError, scheduleApi, type GenerateSummary, type SetupCheck } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { ArchiveIcon, Badge, Button, Card, ConfirmDialog, Skeleton, SparkIcon, Spinner, buttonClassName, useToast } from '@/shared/ui'
import { useScheduleView } from '../model/useScheduleView'
import { MasterScheduleView } from '@/widgets/master-schedule'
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
  const toast = useToast()
  const location = useLocation()
  const [running, setRunning] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(() => (location.state as GenerateLocationState | null)?.confirmRegenerate === true)
  const [missing, setMissing] = useState<SetupCheck[] | null>(null)
  const [stopped, setStopped] = useState(false)
  const [lastRun, setLastRun] = useState<{ version: number; summary: GenerateSummary } | null>(() => {
    const summary = (location.state as GenerateLocationState | null)?.lastRun
    return summary ? { version: term.version, summary } : null
  })

  async function generate(confirmOverwrite: boolean) {
    setRunning(true)
    setMissing(null)
    setStopped(false)
    try {
      const summary = await scheduleApi.generate(confirmOverwrite)
      setLastRun({ version: term.version, summary })
      setConfirmOpen(false)
      schedule.reload()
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
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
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
        icon={<ArchiveIcon width={22} height={22} />}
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

  return (
    <div className="mx-auto max-w-7xl space-y-4 sm:space-y-6">
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Workspace term</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-fg">{workspace.label}</h1>
            <TermStatusBadge term={workspace} />
            {hasSchedule && view?.finalizedAt && <Badge tone="ok">Finalized</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted">
            {hasSchedule && view?.generatedAt
              ? `${plural(slots.length, 'class meeting')} · Last generated ${new Date(view.generatedAt).toLocaleString()}`
              : 'No schedule generated yet'}
          </p>
        </div>
        {hasSchedule && (
          <Button className="h-11 shrink-0" onClick={() => setConfirmOpen(true)} loading={running}>
            <SparkIcon width={18} height={18} aria-hidden="true" />
            Re-Generate
          </Button>
        )}
      </Card>

      <div aria-live="polite" className="space-y-4 empty:hidden">
        {running && (
          <Card className="flex items-center gap-3 p-4 text-sm text-fg">
            <Spinner />
            Checking the setup data, then placing rooms, teachers and times…
          </Card>
        )}
        {!running && run && (
          <Card className="p-4 text-sm">
            <p className="font-semibold text-fg">
              Generation complete: {plural(run.placedClasses, 'class', 'classes')} placed in {plural(run.slotCount, 'slot')}.
            </p>
            <p className="mt-0.5 text-muted">
              {run.lockedKept > 0 && `${plural(run.lockedKept, 'locked slot')} kept. `}
              {run.newExceptions > 0 ? `${plural(run.newExceptions, 'problem')} logged for Problem Reports.` : 'No problems were logged.'}
            </p>
          </Card>
        )}
        {stopped && (
          <Card className="p-4 text-sm text-muted">Generation stays stopped. Open this tab again after completing the setup.</Card>
        )}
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
        <Card role="alert" className="flex flex-wrap items-center justify-between gap-3 border-danger/30 p-4">
          <p className="text-sm text-danger">{schedule.message}</p>
          <Button variant="ghost" onClick={schedule.reload}>
            Try again
          </Button>
        </Card>
      )}

      {hasSchedule && view ? (
        <>
          <ProblemsCard view={view} />
          <MasterScheduleView slots={slots} term={workspace} />
        </>
      ) : (
        !missing && (
          <Card className="flex flex-col items-center px-6 py-12 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
              <SparkIcon width={26} height={26} />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-fg">No schedule yet for this term</h2>
            <p className="mt-1 max-w-md text-sm text-muted">
              Generate the Master Schedule. The setup data is checked first, then every configured block gets its rooms, teachers and times.
            </p>
            <Button className="mt-6" onClick={() => void generate(false)} loading={running}>
              <SparkIcon width={18} height={18} aria-hidden="true" />
              Generate Master Schedule
            </Button>
          </Card>
        )
      )}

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
    </div>
  )
}

function Notice({ icon, title, body, children }: { icon?: ReactNode; title: string; body: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl">
      <Card className="flex flex-col items-center px-6 py-12 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">{icon ?? <SparkIcon width={26} height={26} />}</span>
        <h1 className="mt-4 text-lg font-semibold text-fg">{title}</h1>
        <p className="mt-1 max-w-md text-sm text-muted">{body}</p>
        <div className="mt-6">{children}</div>
      </Card>
    </div>
  )
}
