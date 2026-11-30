import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Dialog } from 'tamagui'

interface DrawerProps {
  open: boolean
  onClose: () => void
  /** Accessible name of the drawer (aria-label). */
  label: string
  children: ReactNode
}

/**
 * Modal drawer that slides in from the left (a left-anchored Tamagui Dialog).
 * Dialog gives the modal behaviour: focus trap (FocusScope `trapped`), Escape
 * and outside-press dismissal (Dismissable), scroll lock, role="dialog" and
 * aria-modal. No animation driver is configured, so it appears without a slide;
 * that also satisfies prefers-reduced-motion.
 */
export function Drawer({ open, onClose, label, children }: DrawerProps) {
  const openerRef = useRef<HTMLElement | null>(null)

  // Remember what had focus (the menu button) before the drawer takes it.
  useLayoutEffect(() => {
    if (open) openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }, [open])

  return (
    <Dialog modal open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal z="drawer">
        <Dialog.Overlay key="drawer-overlay" background="rgba(10, 16, 32, 0.45)" onPress={onClose} />
        <Dialog.Content
          key="drawer-content"
          aria-label={label}
          // Dialog's own close-focus targets a Dialog.Trigger; we have none, so return focus ourselves.
          onCloseAutoFocus={() => openerRef.current?.focus()}
          position="absolute"
          t={0}
          b={0}
          l={0}
          width="min(18rem, 85vw)"
          background="background"
          borderRightWidth={1}
          borderColor="borderColor"
          p={0}
          shadowColor="rgba(10, 16, 32, 0.25)"
          shadowRadius={24}
        >
          {/* Hidden title: gives the dialog its accessible name and silences Tamagui's missing-title warning. */}
          <div className="sr-only">
            <Dialog.Title>{label}</Dialog.Title>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}
