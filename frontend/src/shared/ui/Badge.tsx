import type { ReactNode } from 'react'

export type BadgeTone = 'accent' | 'ok' | 'warn' | 'danger' | 'neutral' | 'brand'

const DOT: Record<BadgeTone, string> = {
  accent: 'bg-accent',
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  neutral: 'bg-muted',
  brand: 'bg-accent',
}

const TEXT: Record<BadgeTone, string> = {
  accent: 'text-accent',
  ok: 'text-fg',
  warn: 'text-warn',
  danger: 'text-danger',
  neutral: 'text-muted',
  brand: 'text-accent',
}

/**
 * Semantic status as a small dot plus text (Active, Inactive, Draft, Finalized, Incomplete).
 * Not decorative: use it only for a real status. An `icon` replaces the dot.
 */
export function Badge({ tone = 'neutral', icon, children }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap ${TEXT[tone]}`}>
      {icon ?? <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} />}
      {children}
    </span>
  )
}
