import type { ReactNode } from 'react'
import type { SheetFormat } from '@/shared/lib'
import { Button } from './Button'
import { Modal } from './Modal'

const OPTIONS: { format: SheetFormat; name: string; note: string }[] = [
  { format: 'xlsx', name: 'Excel (.xlsx)', note: 'A formatted workbook with a styled header.' },
  { format: 'csv', name: 'CSV (.csv)', note: 'Plain text that opens in any program.' },
]

interface FormatDialogProps {
  open: boolean
  title: string
  description?: ReactNode
  onPick: (format: SheetFormat) => void
  onClose: () => void
}

/** The step before every export and import: the user picks CSV or Excel. */
export function FormatDialog({ open, title, description, onPick, onClose }: FormatDialogProps) {
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      size="sm"
      onClose={onClose}
      footer={
        <Button variant="secondary" size="lg" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <button
            key={o.format}
            type="button"
            onClick={() => onPick(o.format)}
            className="flex min-h-[88px] flex-col items-start gap-1 rounded-lg border border-line-strong bg-surface p-4 text-left shadow-[var(--shadow-button)] transition-colors duration-200 hover:bg-surface-2"
          >
            <span className="text-base font-semibold text-fg">{o.name}</span>
            <span className="text-sm text-muted">{o.note}</span>
          </button>
        ))}
      </div>
    </Modal>
  )
}
