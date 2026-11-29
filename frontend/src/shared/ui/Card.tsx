import type { HTMLAttributes, ReactNode } from 'react'

/** White (Night: raised navy) panel with the app's radius and soft shadow. */
export function Card({ className = '', ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={`rounded-2xl border border-line bg-surface shadow-card ${className}`} {...rest} />
}

interface CardHeaderProps {
  title: ReactNode
  /** Short line under the title. */
  description?: ReactNode
  /** Right-aligned controls (a link, a filter). */
  action?: ReactNode
  /** id for aria-labelledby on the Card. */
  titleId?: string
}

export function CardHeader({ title, description, action, titleId }: CardHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 id={titleId} className="text-base font-semibold text-fg">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

/** Grey placeholder block shown while data loads. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-line/70 ${className}`} />
}
