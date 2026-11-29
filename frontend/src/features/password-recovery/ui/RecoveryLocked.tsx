import { formatClock, useCountdown } from '@/shared/lib'

interface RecoveryLockedProps {
  lockedUntil: string
  onExpire: () => void
}

/** Locked state (E1.2): a live mm:ss countdown, then control goes back to the form. */
export function RecoveryLocked({ lockedUntil, onExpire }: RecoveryLockedProps) {
  const secondsLeft = useCountdown(lockedUntil, onExpire)

  return (
    <div role="alert" className="rounded-lg border border-danger p-4 text-center text-fg">
      Too many attempts. Try again in <strong className="tabular-nums">{formatClock(secondsLeft)}</strong>.
    </div>
  )
}
