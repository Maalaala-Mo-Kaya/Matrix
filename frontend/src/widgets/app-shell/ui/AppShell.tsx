import { useCallback, useEffect, useState } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { useSession } from '@/entities/session'
import { TermProvider } from '@/entities/term'
import { SESSION_EXPIRED_EVENT } from '@/shared/api'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

/**
 * Layout of the authenticated area (the Dashboard Hub of flowchart 01/03):
 * sidebar + top bar around the routed page. It also owns the workspace term,
 * so every section sees the same term.
 */
export function AppShell() {
  const { clear } = useSession()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)

  const handleSessionExpired = useCallback(() => {
    clear()
    navigate('/login', { replace: true })
  }, [clear, navigate])

  // Any protected call that finds the session gone sends the admin back to Login.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [handleSessionExpired])

  // The drawer closes on Escape; its links close it on click.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <TermProvider onSessionExpired={handleSessionExpired}>
      <div className="flex min-h-screen bg-bg">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
          <main id="main" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
            <Outlet />
          </main>
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-4 text-xs text-muted sm:px-6 lg:px-8">
            <span>© 2026 Sched Matrix · ACLC College of Mandaue</span>
            <span>Academic scheduling workspace</span>
          </footer>
        </div>
      </div>
    </TermProvider>
  )
}
