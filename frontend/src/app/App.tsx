import { ThemeProvider } from '@/entities/theme'
import { Logo } from '@/shared/ui'

export function App() {
  return (
    <ThemeProvider>
      <main className="flex min-h-screen items-center justify-center">
        <Logo />
      </main>
    </ThemeProvider>
  )
}
