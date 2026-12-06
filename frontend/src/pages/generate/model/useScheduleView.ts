import { useCallback, useEffect, useState } from 'react'
import { useWorkspaceTerm } from '@/entities/term'
import { scheduleApi, type ScheduleSlot, type ScheduleView } from '@/shared/api'
import { errorMessage } from '@/shared/lib'

interface Loaded {
  key: string
  data: ScheduleView | null
  error: string | null
}

export type ScheduleViewState = {
  status: 'loading' | 'ready' | 'error'
  data: ScheduleView | null
  message: string | null
  reload: () => void
  updateSlots: (updater: (slots: ScheduleSlot[]) => ScheduleSlot[]) => void
}

/**
 * The Master Schedule of the workspace term (flowchart 18, 3.2). Refetches
 * when the workspace term changes or after a generation; keeps the previous
 * data on screen while it loads.
 */
export function useScheduleView(): ScheduleViewState {
  const { version } = useWorkspaceTerm()
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded>({ key: '', data: null, error: null })
  const key = `${version}:${attempt}`

  useEffect(() => {
    let cancelled = false
    scheduleApi
      .view()
      .then((data) => {
        if (!cancelled) setLoaded({ key, data, error: null })
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoaded((prev) => ({ key, data: prev.data, error: errorMessage(error) }))
      })
    return () => {
      cancelled = true
    }
  }, [key])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const updateSlots = useCallback(
    (updater: (slots: ScheduleSlot[]) => ScheduleSlot[]) =>
      setLoaded((prev) => (prev.data ? { ...prev, data: { ...prev.data, slots: updater(prev.data.slots) } } : prev)),
    [],
  )
  if (loaded.key !== key) return { status: 'loading', data: loaded.data, message: null, reload, updateSlots }
  if (loaded.error !== null) return { status: 'error', data: loaded.data, message: loaded.error, reload, updateSlots }
  return { status: 'ready', data: loaded.data, message: null, reload, updateSlots }
}
