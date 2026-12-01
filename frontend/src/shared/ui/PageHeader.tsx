import type { ReactNode } from 'react'

interface PageHeaderProps {
  /** The page's single h1. */
  title: ReactNode
  /** At most one muted line (about 65 characters wide). */
  description?: ReactNode
  /** Primary page actions; sit on the right and wrap under the title on mobile. */
  actions?: ReactNode
}

/** Title block that sits on the page background above the content. No eyebrow. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[1.625rem] leading-tight font-bold text-fg lg:text-[2rem]">{title}</h1>
        {description && <p className="mt-1.5 max-w-[65ch] text-base text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
