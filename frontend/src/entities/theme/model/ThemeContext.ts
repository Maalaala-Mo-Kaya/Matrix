import { createContext, useContext } from 'react'
import type { ThemePreference } from '@/shared/api'
import type { ResolvedTheme } from './theme'

export interface ThemeContextValue {
  preference: ThemePreference
  resolved: ResolvedTheme
  /** Updates the preference and localStorage. Saving to the account is the switch-theme feature's job. */
  setPreference: (theme: ThemePreference) => void
}

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used within ThemeProvider')
  return context
}
