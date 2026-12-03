import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, type Session } from '@/shared/api'
import { Spinner } from '@/shared/ui'
import { SessionContext, type SessionStatus } from './SessionContext'

const ANONYMOUS: Session = { authenticated: false, theme: null, user: null }

/**
 * Loads the session once on startup and holds it for the app. Until the API
 * answers, it renders a minimal loading state so the wrong screen never flashes.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .getSession()
      .catch(() => ANONYMOUS)
      .then((result) => {
        if (!cancelled) setSession(result)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const refresh = useCallback(async () => {
    const result = await api.getSession().catch(() => ANONYMOUS)
    setSession(result)
  }, [])

  const clear = useCallback(() => setSession(ANONYMOUS), [])

  const value = useMemo(() => {
    const status: SessionStatus = session === null ? 'loading' : session.authenticated ? 'authenticated' : 'anonymous'
    const user = session?.user ?? null
    return {
      status,
      authenticated: status === 'authenticated',
      user,
      can: (permission: string) => user?.permissions.includes(permission) ?? false,
      refresh,
      clear,
    }
  }, [session, refresh, clear])

  if (value.status === 'loading') {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center text-muted">
        <Spinner className="h-8 w-8" />
        <span className="sr-only">Loading</span>
      </div>
    )
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
