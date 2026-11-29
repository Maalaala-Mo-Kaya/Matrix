import { createContext, useContext } from 'react'
import type { ThemePreference } from '@/shared/api'

export type SessionStatus = 'loading' | 'authenticated' | 'anonymous'

export interface SessionContextValue {
  status: SessionStatus
  authenticated: boolean
  /** Theme saved with the account, or null when none is saved yet. */
  savedTheme: ThemePreference | null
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
