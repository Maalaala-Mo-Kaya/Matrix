import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { AlertTriangleIcon, CheckIcon, XIcon } from './icons'
import { IconButton } from './IconButton'
import { ToastContext, type ToastApi } from './toastContext'

type Tone = 'success' | 'error' | 'info'
interface Toast {
  id: number
  tone: Tone
  message: string
}

let nextId = 1

/** Small notices in the bottom-right corner; they disappear after a few seconds. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (tone: Tone, message: string) => {
      const id = nextId++
      setToasts((list) => [...list.slice(-3), { id, tone, message }])
      window.setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 4000)
    },
    [dismiss],
  )
  const api = useMemo<ToastApi>(
    () => ({ success: (m) => push('success', m), error: (m) => push('error', m), info: (m) => push('info', m) }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex items-start gap-3 rounded-xl bg-ink p-3.5 text-base text-white shadow-card"
          >
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                t.tone === 'success' ? 'bg-ok text-white' : t.tone === 'error' ? 'bg-danger text-white' : 'bg-accent-on-ink text-ink'
              }`}
            >
              {t.tone === 'error' ? <AlertTriangleIcon width={14} height={14} /> : <CheckIcon width={14} height={14} />}
            </span>
            <p className="min-w-0 flex-1 pt-0.5">{t.message}</p>
            <span className="text-white/70 [&_button]:text-inherit [&_button:hover]:bg-ink-2"><IconButton label="Dismiss" size="sm" icon={<XIcon width={16} height={16} />} onClick={() => dismiss(t.id)} /></span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
