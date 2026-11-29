import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { buttonClassName, Card } from '@/shared/ui'

export interface SectionPlaceholderProps {
  icon: ReactNode
  title: string
  summary: string
  /** What this section will do, from the flowchart. */
  plans: string[]
  /** Flowchart pages it implements, for example "18–20". */
  flowchartPages: string
}

/** Stand-in for a Hub section that a later phase builds; keeps navigation working. */
export function SectionPlaceholderPage({ icon, title, summary, plans, flowchartPages }: SectionPlaceholderProps) {
  return (
    <div className="mx-auto max-w-3xl">
      <Card className="p-6 text-center sm:p-10">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent [&>svg]:h-7 [&>svg]:w-7">
          {icon}
        </span>
        <h2 className="mt-5 text-xl font-bold text-fg">{title} is coming next</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted">{summary}</p>
        <ul className="mx-auto mt-6 max-w-md space-y-2 text-left text-sm text-fg">
          {plans.map((plan) => (
            <li key={plan} className="flex gap-2.5 rounded-xl bg-surface-2 px-4 py-2.5">
              <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-solid" />
              {plan}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs text-muted">Flowchart pages {flowchartPages}</p>
        <Link to="/" className={`${buttonClassName('ghost')} mt-4`}>
          Back to the dashboard
        </Link>
      </Card>
    </div>
  )
}
