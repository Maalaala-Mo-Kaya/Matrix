import type { HTMLAttributes, ReactNode } from 'react'

/**
 * A white surface: 1 px line, radius 12, no shadow. One level only: never nest a Section in a Section.
 * `Card` is the old name and stays exported as an alias.
 */
export function Section({ className = '', ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={`rounded-xl border border-line bg-surface ${className}`} {...rest} />
}
export const Card = Section

interface SectionHeaderProps {
  title: ReactNode
  /** One muted line under the title. */
  description?: ReactNode
  /** Right-aligned controls (a link, a filter, a button). */
  action?: ReactNode
  /** id for aria-labelledby on the Section. */
  titleId?: string
}

export function SectionHeader({ title, description, action, titleId }: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 id={titleId} className="text-lg font-bold text-fg">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
export const CardHeader = SectionHeader

/** Grey placeholder block shown while data loads. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-line/70 ${className}`} />
}
