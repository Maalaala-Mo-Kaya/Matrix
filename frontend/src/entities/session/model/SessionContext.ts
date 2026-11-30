import { createContext, useContext } from 'react'

export type SessionStatus = 'loading' | 'authenticated' | 'anonymous'

export interface SessionContextValue {
  status: SessionStatus
  authenticated: boolean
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
