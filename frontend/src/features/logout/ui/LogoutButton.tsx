import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '@/entities/session'
import { api } from '@/shared/api'
import { Button, LogOutIcon, Spinner } from '@/shared/ui'

interface LogoutButtonProps {
  /** 'nav' renders it as a sidebar row (flowchart 03, Log Out). */
  appearance?: 'button' | 'nav'
}

/** Ends the session and returns to Login (flowchart 03, step 1.7). */
export function LogoutButton({ appearance = 'button' }: LogoutButtonProps) {
  const { clear } = useSession()
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)

  async function handleLogout() {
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
        className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted transition hover:bg-brand-red-soft hover:text-brand-red disabled:opacity-60"
      >
        {pending ? <Spinner className="h-[18px] w-[18px]" /> : <LogOutIcon />}
        Log out
      </button>
    )
  }

  return (
    <Button variant="ghost" onClick={handleLogout} loading={pending}>
      Log out
    </Button>
  )
}
