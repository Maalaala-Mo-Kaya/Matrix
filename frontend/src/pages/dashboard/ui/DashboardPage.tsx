import { AppHeader } from '@/widgets/app-header'

/** Placeholder until the Dashboard Hub phase. */
export function DashboardPage() {
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-5 py-10">
        <h1 className="text-2xl font-semibold text-fg">Dashboard</h1>
        <p className="mt-2 text-muted">Dashboard Hub comes next</p>
      </main>
    </div>
  )
}
