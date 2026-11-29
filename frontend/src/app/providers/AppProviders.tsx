import type { ReactNode } from 'react'
import { AuthProvider } from '@/entities/session'
import { ThemeProvider } from '@/entities/theme'
import { ToastProvider } from '@/shared/ui'
import { SessionThemeSync } from './SessionThemeSync'

/** Theme first, so even the startup loading state uses the saved theme. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <SessionThemeSync />
          {children}
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
