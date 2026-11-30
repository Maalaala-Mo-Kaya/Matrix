import type { ReactNode } from 'react'
import { AuthProvider } from '@/entities/session'
import { ToastProvider } from '@/shared/ui'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>{children}</AuthProvider>
    </ToastProvider>
  )
}
