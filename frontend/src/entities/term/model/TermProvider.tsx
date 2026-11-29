import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, SessionExpiredError, type TermList } from '@/shared/api'
import { TermContext, type TermContextValue, type TermStatus } from './TermContext'

interface TermProviderProps {
  children: ReactNode
  /** Called when the API says the session ended, so the app can return to Login. */
  onSessionExpired: () => void
}

/** Loads the term list once (flowchart 03, step 1.4) and holds the global workspace term. */
export function TermProvider({ children, onSessionExpired }: TermProviderProps) {
  const [status, setStatus] = useState<TermStatus>('loading')
  const [list, setList] = useState<TermList>({ terms: [], workspaceTermId: null })
  const [version, setVersion] = useState(0)

  const handleError = useCallback(
    (error: unknown) => {
      if (error instanceof SessionExpiredError) onSessionExpired()
      else setStatus('error')
    },
    [onSessionExpired],
  )

  const reload = useCallback(async () => {
    setStatus('loading')
    try {
      setList(await api.getTerms())
      setStatus('ready')
    } catch (error) {
      handleError(error)
    }
  }, [handleError])

  useEffect(() => {
    let cancelled = false
    api
      .getTerms()
      .then((result) => {
        if (cancelled) return
        setList(result)
        setStatus('ready')
      })
      .catch((error: unknown) => {
        if (!cancelled) handleError(error)
      })
    return () => {
      cancelled = true
    }
  }, [handleError])

  const select = useCallback(
    async (termId: string) => {
      try {
        const result = await api.selectWorkspaceTerm(termId)
        setList({ terms: result.terms, workspaceTermId: result.workspaceTermId })
        setVersion((v) => v + 1)
        return result.archivedCount
      } catch (error) {
        if (error instanceof SessionExpiredError) onSessionExpired()
        throw error
      }
    },
    [onSessionExpired],
  )

  const value = useMemo<TermContextValue>(() => {
    const workspace = list.terms.find((t) => t.id === list.workspaceTermId) ?? null
    return {
      status,
      terms: list.terms,
      workspace,
      readOnly: workspace?.isArchived ?? false,
      version,
      select,
      reload,
    }
  }, [status, list, version, select, reload])

  return <TermContext.Provider value={value}>{children}</TermContext.Provider>
}
