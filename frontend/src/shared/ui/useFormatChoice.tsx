import { useState, type ReactNode } from 'react'
import type { SheetFormat } from '@/shared/lib'
import { FormatDialog } from './FormatDialog'

/**
 * Asks "CSV or Excel?" and then runs the action with the answer.
 * `choose(run)` opens the dialog; render `dialog` once in the page.
 */
export function useFormatChoice(title: string, description?: ReactNode) {
  const [pending, setPending] = useState<((format: SheetFormat) => void) | null>(null)
  const dialog = (
    <FormatDialog
      open={pending !== null}
      title={title}
      description={description}
      onClose={() => setPending(null)}
      onPick={(format) => {
        const run = pending
        setPending(null)
        run?.(format)
      }}
    />
  )
  return { choose: (run: (format: SheetFormat) => void) => setPending(() => run), dialog }
}
