import { useCallback, useEffect, useState } from 'react'
import { useWorkspaceTerm } from '@/entities/term'
import { scheduleApi, type Capacity } from '@/shared/api'

/**
 * The capacity check of the workspace term (flowchart 18, D3.3a). A warning only: if it
 * cannot be loaded the page simply shows no card.
 */
export function useCapacity(): { data: Capacity | null; reload: () => void } {
  const { version } = useWorkspaceTerm()
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{ key: string; data: Capacity | null }>({ key: '', data: null })
  const key = `${version}:${attempt}`

  useEffect(() => {
    let cancelled = false
    scheduleApi
      .capacity()
      .then((data) => {
        if (!cancelled) setLoaded({ key, data })
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, data: null })
      })
    return () => {
      cancelled = true
    }
  }, [key])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { data: loaded.key === key ? loaded.data : null, reload }
}
