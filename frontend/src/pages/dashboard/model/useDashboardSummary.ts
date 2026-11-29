import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '@/entities/session'
import { useWorkspaceTerm } from '@/entities/term'
import { api, SessionExpiredError, type DashboardSummary } from '@/shared/api'

interface Loaded {
  /** Which request produced this result (workspace version + retry count). */
  key: string
  data: DashboardSummary | null
  error: string | null
}

export type DashboardSummaryState =
  | { status: 'loading'; data: DashboardSummary | null; retry: () => void }
  | { status: 'ready'; data: DashboardSummary; retry: () => void }
  | { status: 'error'; data: DashboardSummary | null; message: string; retry: () => void }

/**
 * Loads the KPI counts and setup checks, and refetches when the workspace term
 * changes. While a refetch runs, the previous data stays on screen.
 */
export function useDashboardSummary(): DashboardSummaryState {
  const { version } = useWorkspaceTerm()
  const { clear } = useSession()
  const navigate = useNavigate()
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded>({ key: '', data: null, error: null })
  const key = `${version}:${attempt}`

  useEffect(() => {
    let cancelled = false
    api
      .getDashboardSummary()
      .then((data) => {
        if (!cancelled) setLoaded({ key, data, error: null })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (error instanceof SessionExpiredError) {
          clear()
          navigate('/login', { replace: true })
          return
        }
        setLoaded((prev) => ({
          key,
          data: prev.data,
          error: error instanceof Error ? error.message : 'The dashboard could not load.',
        }))
      })
    return () => {
      cancelled = true
    }
  }, [key, clear, navigate])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  if (loaded.key !== key) return { status: 'loading', data: loaded.data, retry }
  if (loaded.error !== null) return { status: 'error', data: loaded.data, message: loaded.error, retry }
  if (loaded.data === null) return { status: 'loading', data: null, retry }
  return { status: 'ready', data: loaded.data, retry }
}
