import { useCallback, useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { useSession } from '@/entities/session'
import { TermProvider } from '@/entities/term'
import { SESSION_EXPIRED_EVENT } from '@/shared/api'
import { PageHeader } from '@/shared/ui'
import { findNavItem } from '../config/nav'
import { ArchivedNotice } from './ArchivedNotice'
import { Masthead } from './Masthead'

/** Page title and description for routes whose page does not render its own PageHeader yet. */
function DefaultPageHeader() {
  const { pathname } = useLocation()
  const page = findNavItem(pathname)
  if (page.ownsHeader) return null
  return <PageHeader title={page.label} description={page.description} />
}

/**
 * Layout of the authenticated area (the Dashboard Hub of flowchart 01/03):
 * ink masthead above the routed page. It also owns the workspace term,
 * so every section sees the same term.
 */
export function AppShell() {
  const { clear } = useSession()
  const navigate = useNavigate()

  const handleSessionExpired = useCallback(() => {
    clear()
    navigate('/login', { replace: true })
  }, [clear, navigate])

  // Any protected call that finds the session gone sends the admin back to Login.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [handleSessionExpired])

  return (
    <TermProvider onSessionExpired={handleSessionExpired}>
      <div className="flex min-h-screen flex-col bg-bg">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <Masthead />
        <ArchivedNotice />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          <DefaultPageHeader />
          <Outlet />
        </main>
        <footer className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-4 text-sm text-muted sm:px-6 lg:px-8">
          <span>© 2026 Sched Matrix · ACLC College of Mandaue</span>
          <span>Academic scheduling workspace</span>
        </footer>
      </div>
    </TermProvider>
  )
}
