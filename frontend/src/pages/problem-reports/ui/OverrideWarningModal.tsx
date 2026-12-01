import type { OverrideWarning } from '@/shared/api'
import { AlertTriangleIcon, Button, Modal } from '@/shared/ui'

const KIND_LABEL: Record<OverrideWarning['kind'], string> = {
  clash: 'Time clash',
  capacity: 'Room',
  priority: 'Room priority',
  qualification: 'Teacher',
  units: 'Unit limit',
}

/**
 * Three-Button Warning Modal (flowchart 22, E4.1 and D4.3): the exact
 * violations, then Modify (back to the form), Cancel (discard the edit) or
 * Confirm Override (save it anyway, locked).
 */
export function OverrideWarningModal({
  warnings,
  pending,
  onModify,
  onCancel,
  onConfirm,
}: {
  warnings: OverrideWarning[]
  pending: boolean
  onModify: () => void
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Modal
      open
      title="This change breaks a rule"
      description="Review the problems below before saving."
      onClose={onModify}
      busy={pending}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={pending} className="mr-auto">
            Cancel
          </Button>
          <Button variant="secondary" onClick={onModify} disabled={pending}>
            Modify
          </Button>
          <Button className="h-10!" onClick={onConfirm} loading={pending}>
            Confirm Override
          </Button>
        </>
      }
    >
      <ul className="space-y-2">
        {warnings.map((w, i) => (
          <li key={i} className="flex items-start gap-3 rounded-lg bg-warn-soft px-3 py-2.5 text-sm">
            <AlertTriangleIcon width={16} height={16} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
            <span>
              <span className="font-semibold text-fg">{KIND_LABEL[w.kind]}: </span>
              <span className="text-fg">{w.message}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        Confirm Override saves it anyway and locks it. Cancel discards the edit; Modify goes back to the form.
      </p>
    </Modal>
  )
}
