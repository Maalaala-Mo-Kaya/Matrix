import type { ReactNode } from 'react'

export type BadgeTone = 'accent' | 'ok' | 'warn' | 'danger' | 'neutral' | 'brand'

const TONES: Record<BadgeTone, string> = {
  accent: 'bg-accent-soft text-accent',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-brand-red-soft text-danger',
  neutral: 'bg-surface-2 text-muted ring-1 ring-inset ring-line',
  brand: 'bg-brand-red-soft text-brand-red',
}

/** Small rounded status label. */
export function Badge({ tone = 'neutral', icon, children }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}
    >
      {icon}
      {children}
    </span>
  )
}
