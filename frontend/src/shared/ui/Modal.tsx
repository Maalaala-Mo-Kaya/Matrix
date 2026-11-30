import { useId, type FormEvent, type ReactNode } from 'react'
import { Dialog } from 'tamagui'
import { Button } from './Button'
import { XIcon } from './icons'

const WIDTH_REM = { sm: 28, md: 36, lg: 52, xl: 72 }

interface ModalProps {
  open: boolean
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: keyof typeof WIDTH_REM
  /** While true, Escape and the close button do nothing. */
  busy?: boolean
}

/** Modal dialog on Tamagui Dialog: focus trap, Escape and outside press close it, focus returns to the opener. */
export function Modal({ open, title, description, onClose, children, footer, size = 'md', busy = false }: ModalProps) {
  return (
    // While busy, Escape and outside presses are ignored.
    <Dialog modal open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      {/* Dialog level (50), under Toast (60). A second dialog opened from the first portals later into
          <body> at the same level, so it paints above. */}
      <Dialog.Portal z="dialog">
        <Dialog.Overlay bg="rgba(0, 0, 0, 0.5)" />
        <Dialog.Content
          bg="background"
          color="color"
          borderWidth={1}
          borderColor="borderColor"
          rounded={16}
          p={0}
          width={`min(${WIDTH_REM[size]}rem, calc(100vw - 2rem))`}
          maxH="calc(100dvh - 2rem)"
          overflow="hidden"
          flexDirection="column"
          boxShadow="0 20px 25px -5px rgb(0 0 0 / 0.2)"
        >
      <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <Dialog.Title render="h2" m={0} fontSize={18} fontWeight="600" color="color">
            {title}
          </Dialog.Title>
          {description && (
            <Dialog.Description render="p" m={0} mt={2} fontSize={14} color="var(--muted)">
              {description}
            </Dialog.Description>
          )}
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
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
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
          <Button type="submit" form={formId} size="md" loading={pending}>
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
