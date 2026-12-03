import { useState, type ReactNode } from 'react'
import { AlertDialog } from 'tamagui'
import { Button } from './Button'
import { TextInput } from './fields'
import { DialogLayout, DialogProse } from './DialogLayout'
import { dialogContentProps, dialogDescriptionProps, dialogTitleProps } from './dialogStyles'

const squash = (value: string) => value.replace(/\s+/g, ' ').trim().toLowerCase()
const sameText = (a: string, b: string) => squash(a) === squash(b)

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** 'danger' paints the confirm button red (delete, deactivate). */
  tone?: 'default' | 'danger'
  /** When set, the confirm button stays off until the user types this text (case and extra spaces ignored). */
  typeToConfirm?: string
  /** Shows a spinner on the confirm button and blocks closing. */
  pending?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Modal confirmation on Tamagui AlertDialog, laid out like Modal (header with close button,
 * scrolling body, footer): focus is trapped, Escape cancels (unless pending), and focus
 * returns to the opener when it closes. Buttons stack full width on phones.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'default',
  typeToConfirm,
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('')
  if (!open && typed !== '') setTyped('') // start empty every time the dialog opens
  const matches = typeToConfirm === undefined || sameText(typed, typeToConfirm)
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !pending && onCancel()}>
      {/* Dialog level (50), under Toast (60). */}
      <AlertDialog.Portal z="dialog">
        <AlertDialog.Overlay bg="rgba(11, 26, 63, 0.5)" />
        <AlertDialog.Content {...dialogContentProps('sm')}>
          <DialogLayout
            title={
              <AlertDialog.Title render="h2" {...dialogTitleProps}>
                {title}
              </AlertDialog.Title>
            }
            onClose={onCancel}
            closeDisabled={pending}
            footer={
              <>
                <Button variant="secondary" size="lg" onClick={onCancel} disabled={pending}>
                  {cancelLabel}
                </Button>
                <Button variant={tone === 'danger' ? 'danger-solid' : 'primary'} size="lg" onClick={onConfirm} loading={pending} disabled={!matches}>
                  {confirmLabel}
                </Button>
              </>
            }
          >
            <AlertDialog.Description render="div" {...dialogDescriptionProps} mt={0}>
              <DialogProse>
                {children}
                {typeToConfirm !== undefined && (
                  <TextInput
                    label={`Type "${typeToConfirm}" to confirm`}
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                  />
                )}
              </DialogProse>
            </AlertDialog.Description>
          </DialogLayout>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog>
  )
}
