import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useSession } from '@/entities/session'
import { LogoutButton } from '@/features/logout'
import { SlidersIcon } from '@/shared/ui'

/** Round "A" button on the masthead; opens the name line, Password & Security and Log out. */
export function AccountMenu() {
  const { user } = useSession()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-base font-semibold text-white transition-colors duration-200 ease-out hover:bg-white/25"
      >
        {(user?.displayName || user?.username || 'A').charAt(0).toUpperCase()}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-line bg-surface p-1.5 text-fg shadow-card"
        >
          <p className="px-3 py-2 text-sm text-muted">
            <span className="font-semibold text-fg">{user?.displayName || user?.username}</span> · {user?.role}
          </p>
          <div className="my-1 h-px bg-line" />
          <Link
            role="menuitem"
            onClick={() => setOpen(false)}
            to="/settings"
            className="flex h-11 items-center gap-3 rounded-lg px-3 text-base font-medium transition-colors duration-200 ease-out hover:bg-surface-2"
          >
            <SlidersIcon width={18} height={18} />
            Settings
          </Link>
          <LogoutButton appearance="nav" role="menuitem" />
        </div>
      )}
    </div>
  )
}
