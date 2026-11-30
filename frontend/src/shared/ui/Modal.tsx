import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react'
import { Button } from './Button'
import { XIcon } from './icons'

const SIZES = { sm: 'w-[min(28rem,calc(100vw-2rem))]', md: 'w-[min(36rem,calc(100vw-2rem))]', lg: 'w-[min(52rem,calc(100vw-2rem))]', xl: 'w-[min(72rem,calc(100vw-2rem))]' }

interface ModalProps {
  open: boolean
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: keyof typeof SIZES
  /** While true, Escape and the close button do nothing. */
  busy?: boolean
}

/** Modal dialog on the native <dialog> element: focus trap, Escape to close, focus returns to the opener. */
export function Modal({ open, title, description, onClose, children, footer, size = 'md', busy = false }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] ${SIZES[size]} flex-col rounded-2xl border border-line bg-surface p-0 text-fg shadow-xl open:flex`}
    >
      <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="-mr-2 rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50"
        >
          <XIcon />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{open && children}</div>
      {footer && <footer className="flex flex-col-reverse gap-2 border-t border-line px-6 py-4 sm:flex-row sm:justify-end">{footer}</footer>}
    </dialog>
  )
}

interface FormModalProps extends Omit<ModalProps, 'footer' | 'busy'> {
  onSubmit: () => void | Promise<void>
  submitLabel?: string
  pending?: boolean
  /** Message for the whole form (a field error shows next to its field instead). */
  error?: string | null
  /** Extra buttons on the left of the footer. */
  secondary?: ReactNode
}

/** Modal wrapping a form: Enter submits, Save shows a spinner, errors appear above the fields. */
export function FormModal({ onSubmit, submitLabel = 'Save', pending = false, error, secondary, children, ...modal }: FormModalProps) {
  const formId = useId()
  function handle(event: FormEvent) {
    event.preventDefault()
    if (!pending) void onSubmit()
  }
  return (
    <Modal
      {...modal}
      busy={pending}
      footer={
        <>
          {secondary && <div className="mr-auto flex gap-2">{secondary}</div>}
          <Button variant="ghost" onClick={modal.onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} className="h-10!" loading={pending}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handle} noValidate className="space-y-4">
        {error && (
          <p role="alert" className="rounded-xl bg-brand-red-soft px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        {children}
      </form>
    </Modal>
  )
}
