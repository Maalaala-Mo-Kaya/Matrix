import { useId, type FormEvent, type ReactNode } from 'react'
import { Dialog } from 'tamagui'
import { Button } from './Button'
import { DialogLayout } from './DialogLayout'
import { dialogContentProps, dialogDescriptionProps, dialogTitleProps, type DialogSize } from './dialogStyles'

interface ModalProps {
  open: boolean
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: DialogSize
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
        <Dialog.Overlay bg="rgba(11, 26, 63, 0.5)" />
        <Dialog.Content {...dialogContentProps(size)}>
          <DialogLayout
            title={
              <Dialog.Title render="h2" {...dialogTitleProps}>
                {title}
              </Dialog.Title>
            }
            description={
              description && (
                <Dialog.Description render="p" {...dialogDescriptionProps}>
                  {description}
                </Dialog.Description>
              )
            }
            onClose={onClose}
            closeDisabled={busy}
            footer={footer}
          >
            {open && children}
          </DialogLayout>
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
          <Button variant="secondary" size="lg" onClick={modal.onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} size="lg" loading={pending}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handle} noValidate className="space-y-4">
        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        {children}
      </form>
    </Modal>
  )
}
