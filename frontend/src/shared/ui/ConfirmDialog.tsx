import type { ReactNode } from 'react'
import { AlertDialog } from 'tamagui'
import { Button } from './Button'

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** Shows a spinner on the confirm button and blocks closing. */
  pending?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Modal confirmation on Tamagui AlertDialog: focus is trapped, Escape cancels
 * (unless pending), and focus returns to the opener when it closes.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !pending && onCancel()}>
      {/* Dialog level (50), under Toast (60). */}
      <AlertDialog.Portal z="dialog">
        <AlertDialog.Overlay bg="rgba(0, 0, 0, 0.5)" />
        <AlertDialog.Content
          bg="background"
          color="color"
          borderWidth={1}
          borderColor="borderColor"
          rounded={16}
          p={24}
          width="min(28rem, calc(100vw - 2rem))"
          maxH="calc(100dvh - 2rem)"
          overflow="auto"
          boxShadow="0 20px 25px -5px rgb(0 0 0 / 0.2)"
        >
          <AlertDialog.Title render="h2" m={0} fontSize={18} fontWeight="600" color="color">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description render="div" mt={8} fontSize={14} lineHeight={22} color="var(--muted)">
            {children}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onCancel} disabled={pending}>
              {cancelLabel}
            </Button>
            <Button variant="primary" size="md" onClick={onConfirm} loading={pending}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog>
  )
}
