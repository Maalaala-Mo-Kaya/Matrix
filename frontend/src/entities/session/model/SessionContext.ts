import { createContext, useContext } from 'react'
import type { SessionUser } from '@/shared/api'

export type SessionStatus = 'loading' | 'authenticated' | 'anonymous'

export interface SessionContextValue {
  status: SessionStatus
  authenticated: boolean
  /** The signed-in user with their role, or null when signed out. */
  user: SessionUser | null
  /** True when the user's role holds this permission code (the server checks it again). */
  can: (permission: string) => boolean
  /** Re-reads the session from the API (for example right after login). */
  refresh: () => Promise<void>
  /** Marks the session as ended locally, after a successful logout call. */
  clear: () => void
}

export const SessionContext = createContext<SessionContextValue | undefined>(undefined)

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSession must be used within AuthProvider')
  return context
}
