import type { ReactNode } from 'react'
import { AuthProvider } from '@/entities/session'
import { ToastProvider, UiProvider } from '@/shared/ui'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <UiProvider>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </UiProvider>
  )
}
