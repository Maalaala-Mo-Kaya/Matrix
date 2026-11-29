import { useCallback, useEffect, useState } from 'react'
import { configApi, SessionExpiredError, type ConfigResource } from '@/shared/api'

interface ListState<T> {
  key: string
  rows: T[]
  error: string | null
}

/**
 * Loads a Configuration list and keeps it in state. `reload` refetches;
 * `setRows` applies a saved change locally (immediate save, flowchart 04).
 * `dep` refetches when it changes (for example the workspace term version).
 */
export function useConfigList<T>(resource: ConfigResource, dep: unknown = null) {
  const [attempt, setAttempt] = useState(0)
  const key = `${resource}:${String(dep)}:${attempt}`
  const [state, setState] = useState<ListState<T>>({ key: '', rows: [], error: null })

  useEffect(() => {
    let cancelled = false
    configApi
      .list<T>(resource)
      .then((rows) => {
        if (!cancelled) setState({ key, rows, error: null })
      })
      .catch((error: unknown) => {
        if (cancelled || error instanceof SessionExpiredError) return
        setState((prev) => ({ key, rows: prev.rows, error: error instanceof Error ? error.message : 'Could not load the list.' }))
      })
    return () => {
      cancelled = true
    }
  }, [resource, key])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const setRows = useCallback((update: (rows: T[]) => T[]) => setState((prev) => ({ ...prev, rows: update(prev.rows) })), [])

  return { rows: state.rows, loading: state.key !== key, error: state.error, reload, setRows }
}

/** Message for any failed call; field errors carry their field. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Try again.'): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/** Case- and space-insensitive search across a few fields. */
export function matches(query: string, ...values: (string | number | null | undefined)[]): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return values.some((v) => v !== null && v !== undefined && String(v).toLowerCase().includes(q))
}
