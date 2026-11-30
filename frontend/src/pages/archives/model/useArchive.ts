import { useCallback, useEffect, useState } from 'react'
import { useWorkspaceTerm } from '@/entities/term'
import { scheduleApi, type ScheduleView, type TermScheduleSummary } from '@/shared/api'
import { errorMessage } from '@/shared/lib'

interface Data {
  schedule: ScheduleView
  terms: TermScheduleSummary[]
}

interface Loaded {
  key: string
  data: Data | null
  error: string | null
}

export interface ArchiveState {
  status: 'loading' | 'ready' | 'error'
  data: Data | null
  message: string | null
  reload: () => void
}

/** The workspace term's schedule plus every term's status (flowchart 23, 5.1 and 5.3). */
export function useArchive(): ArchiveState {
  const { version } = useWorkspaceTerm()
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded>({ key: '', data: null, error: null })
  const key = `${version}:${attempt}`

  useEffect(() => {
    let cancelled = false
    Promise.all([scheduleApi.view(), scheduleApi.terms()])
      .then(([schedule, terms]) => {
        if (!cancelled) setLoaded({ key, data: { schedule, terms }, error: null })
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoaded((prev) => ({ key, data: prev.data, error: errorMessage(error) }))
      })
    return () => {
      cancelled = true
    }
  }, [key])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  if (loaded.key !== key) return { status: 'loading', data: loaded.data, message: null, reload }
  if (loaded.error !== null) return { status: 'error', data: loaded.data, message: loaded.error, reload }
  return { status: 'ready', data: loaded.data, message: null, reload }
}
