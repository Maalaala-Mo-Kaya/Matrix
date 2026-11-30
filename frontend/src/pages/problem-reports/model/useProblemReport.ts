import { useCallback, useEffect, useState } from 'react'
import { useWorkspaceTerm } from '@/entities/term'
import { problemsApi, scheduleApi, type ProblemsView, type ScheduleView } from '@/shared/api'
import { errorMessage } from '@/shared/lib'

interface Data {
  problems: ProblemsView
  schedule: ScheduleView
}

interface Loaded {
  key: string
  data: Data | null
  error: string | null
}

export interface ProblemReportState {
  status: 'loading' | 'ready' | 'error'
  data: Data | null
  message: string | null
  reload: () => void
}

/**
 * The Problem / Conflict Report of the workspace term (flowchart 22, 4.1):
 * the open problems plus the schedule for the grid. Refetches when the
 * workspace term changes or after a change; keeps old data while loading.
 */
export function useProblemReport(): ProblemReportState {
  const { version } = useWorkspaceTerm()
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded>({ key: '', data: null, error: null })
  const key = `${version}:${attempt}`

  useEffect(() => {
    let cancelled = false
    Promise.all([problemsApi.view(), scheduleApi.view()])
      .then(([problems, schedule]) => {
        if (!cancelled) setLoaded({ key, data: { problems, schedule }, error: null })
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
