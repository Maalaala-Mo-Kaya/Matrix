import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '@/entities/session'
import { api } from '@/shared/api'
import { Button } from '@/shared/ui'

/** Ends the session and returns to Login. */
export function LogoutButton() {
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

  return (
    <Button variant="ghost" onClick={handleLogout} loading={pending}>
      Log out
    </Button>
  )
}
