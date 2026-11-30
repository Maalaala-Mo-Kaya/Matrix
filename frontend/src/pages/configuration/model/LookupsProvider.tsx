import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useWorkspaceTerm } from '@/entities/term'
import { configApi, type Lookups } from '@/shared/api'
import { LookupsContext } from './lookupsContext'

/** Loads every dropdown list once for the Configuration page; tabs call reload() after reference changes. */
export function LookupsProvider({ children }: { children: ReactNode }) {
  const { version } = useWorkspaceTerm()
  const [data, setData] = useState<Lookups | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    configApi
      .lookups()
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [attempt, version])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const value = useMemo(() => ({ data, reload }), [data, reload])
  return <LookupsContext.Provider value={value}>{children}</LookupsContext.Provider>
}
