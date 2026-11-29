import { useEffect, useRef, useState } from 'react'

const TICK_MS = 1000

/** Seconds left until `until` (ISO string), ticking every second. Calls onExpire once at zero. */
export function useCountdown(until: string, onExpire: () => void): number {
  const target = new Date(until).getTime()
  const [now, setNow] = useState(() => Date.now())
  const onExpireRef = useRef(onExpire)

  useEffect(() => {
    onExpireRef.current = onExpire
  })

  useEffect(() => {
    const timer = setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= target) {
        clearInterval(timer)
        onExpireRef.current()
      }
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [target])

  return Math.max(0, Math.ceil((target - now) / 1000))
}

/** 125 -> "02:05" */
export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
