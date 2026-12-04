import { useState } from 'react'
import { useNavigate } from 'react-router'
import { configApi, scheduleApi, type FacultyRow } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { Button, Modal, useToast } from '@/shared/ui'

interface DepartureModalProps {
  /** The teacher being deactivated, with the number of slots in non-archived terms. */
  target: { row: FacultyRow; slots: number } | null
  onClose: () => void
  onDeparted: (row: FacultyRow) => void
}

/**
 * Faculty Departure (flowchart 16): a teacher with slots in an active or future
 * term. Cancel keeps the teacher active. Option A (recommended) unassigns only
 * this teacher; the vacated classes go to Problem Reports for Auto-Fill.
 * Option B rebuilds the active term from scratch after the Overwrite
 * Confirmation. Either way the teacher is deactivated in the same change.
 */
export function DepartureModal({ target, onClose, onDeparted }: DepartureModalProps) {
  const toast = useToast()
  const navigate = useNavigate()
  const [confirmB, setConfirmB] = useState(false)
  const [pending, setPending] = useState<'A' | 'B' | null>(null)

  async function depart(option: 'A' | 'B') {
    if (!target) return
    setPending(option)
    try {
      const result = await configApi.departFaculty(target.row.id, option)
      onDeparted({ ...target.row, is_active: false })
      setConfirmB(false)
      onClose()
      if (result.regenerate) {
        // Connector OB: the Overwrite Confirmation was given here, so the Re-Generate runs now.
        try {
          const lastRun = await scheduleApi.generate(true)
          toast.success(`${target.row.name} deactivated and the term was re-generated.`)
          navigate('/generate', { state: { lastRun } })
        } catch (error) {
          toast.error(`${target.row.name} deactivated, but the Re-Generate did not run: ${errorMessage(error)}`)
          navigate('/generate')
        }
      } else {
        toast.success(`${target.row.name} deactivated. ${result.vacated} vacated slots are in Problem Reports for Auto-Fill.`)
      }
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(null)
    }
  }

  const close = () => {
    setConfirmB(false)
    onClose()
  }

  return (
    <Modal
      open={target !== null}
      title={`Deactivate ${target?.row.name ?? 'teacher'}?`}
      description={`This teacher has ${target?.slots ?? 0} scheduled slots in the active or future terms.`}
      onClose={close}
      busy={pending !== null}
      size="md"
      footer={
        <Button variant="secondary" onClick={close} disabled={pending !== null}>
          Cancel · keep the teacher active
        </Button>
      }
    >
      {!confirmB ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => void depart('A')}
            disabled={pending !== null}
            className="w-full rounded-lg border border-accent bg-accent-soft p-4 text-left transition-colors duration-200 hover:brightness-105 disabled:opacity-60"
          >
            <span className="flex flex-wrap items-center gap-2 font-semibold text-fg">
              Option A · Unassign only this teacher
            </span>
            <span className="mt-1 block text-sm text-muted">
              Classes keep their room and time. Each vacated class goes to Problem Reports, where Auto-Fill picks the next qualified teacher.
            </span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmB(true)}
            disabled={pending !== null}
            className="w-full rounded-lg border border-line p-4 text-left transition-colors duration-200 hover:bg-surface-2 disabled:opacity-60"
          >
            <span className="font-semibold text-fg">Option B · Full re-generate of the active term</span>
            <span className="mt-1 block text-sm text-muted">Rebuilds the active term without this teacher. Locked classes keep their room and time but lose the teacher and go to Problem Reports; classes in future terms are unassigned the same way.</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
            <strong>Overwrite confirmation.</strong> Every automated slot of the active term will be rebuilt. Locked manual overrides stay, but this teacher is removed from them
            and from future-term slots; those classes go to Problem Reports.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmB(false)} disabled={pending !== null}>
              Back
            </Button>
            <Button onClick={() => void depart('B')} loading={pending === 'B'}>
              Confirm and re-generate
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
