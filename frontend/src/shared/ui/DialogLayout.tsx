import type { ReactNode } from 'react'
import { IconButton } from './IconButton'
import { XIcon } from './icons'

/**
 * The one dialog layout (styles live in dialogStyles.ts). Modal (Tamagui Dialog) and ConfirmDialog (Tamagui AlertDialog) both render
 * through it, so a form modal and a confirmation always share header, body, footer and text style.
 * Line heights are pixel strings on purpose: a bare number on a Tamagui text prop is a multiple of the
 * font size (22 on 15px text gave 330px lines).
 */

interface DialogLayoutProps {
  /** The primitive's Title element (Dialog.Title or AlertDialog.Title). */
  title: ReactNode
  /** The primitive's Description element, shown under the title. */
  description?: ReactNode
  onClose: () => void
  /** While true the close button does nothing. */
  closeDisabled?: boolean
  children: ReactNode
  footer?: ReactNode
}

export function DialogLayout({ title, description, onClose, closeDisabled = false, children, footer }: DialogLayoutProps) {
  return (
    <>
      <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
        <div className="flex min-w-0 flex-col">
          {title}
          {description}
        </div>
        <IconButton label="Close" icon={<XIcon />} onClick={onClose} disabled={closeDisabled} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
      {footer && <footer className="flex flex-col-reverse gap-2 border-t border-line px-6 py-4 sm:flex-row sm:justify-end">{footer}</footer>}
    </>
  )
}

/** Text style for dialog bodies: paragraphs, notes and lists look the same in every dialog. */
export function DialogProse({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-3 text-[15px] leading-[22px] text-muted [&_li]:text-fg [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">{children}</div>
  )
}
