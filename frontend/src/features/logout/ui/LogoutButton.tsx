import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '@/entities/session'
import { api } from '@/shared/api'
import { Button, LogOutIcon, Spinner } from '@/shared/ui'

interface LogoutButtonProps {
  /** 'nav' renders it as a menu row (account menu and mobile drawer; flowchart 03, Log Out). */
  appearance?: 'button' | 'nav'
  /** ARIA role of the nav-style button, for example 'menuitem' inside a menu. */
  role?: 'menuitem'
  /** Runs just before the request starts (to close a menu). */
  onStart?: () => void
}

/** Ends the session and returns to Login (flowchart 03, step 1.7). */
export function LogoutButton({ appearance = 'button', role, onStart }: LogoutButtonProps) {
  const { clear } = useSession()
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)

  async function handleLogout() {
    onStart?.()
    setPending(true)
    try {
      await api.logout()
      clear()
      navigate('/login', { replace: true })
    } catch {
      setPending(false)
    }
  }

  if (appearance === 'nav') {
    return (
      <button
        type="button"
        onClick={handleLogout}
        disabled={pending}
        role={role}
        className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-base font-medium text-fg transition-colors duration-200 ease-out hover:bg-surface-2 disabled:opacity-60"
      >
        {pending ? <Spinner className="h-[18px] w-[18px]" /> : <LogOutIcon />}
        Log out
      </button>
    )
  }

  return (
    <Button variant="secondary" onClick={handleLogout} loading={pending}>
      Log out
    </Button>
  )
}
