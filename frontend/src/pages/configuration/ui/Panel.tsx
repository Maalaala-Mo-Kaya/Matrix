import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeftIcon, Badge, Button, Card, PlusIcon, SearchInput } from '@/shared/ui'

interface PanelProps {
  title: string
  description: ReactNode
  /** Back link for a sub-page (for example Semester Types → Semester / Terms). */
  back?: { to: string; label: string }
  search?: { value: string; onChange: (v: string) => void; label: string }
  /** Primary add button. */
  onAdd?: () => void
  addLabel?: string
  /** Other buttons next to Add. */
  actions?: ReactNode
  /** Filters under the header (department / course pickers). */
  filters?: ReactNode
  error?: string | null
  onRetry?: () => void
  readOnly?: boolean
  children: ReactNode
}

/** Frame of one Configuration tab: header, search, actions, then the table. */
export function Panel({ title, description, back, search, onAdd, addLabel = 'Add', actions, filters, error, onRetry, readOnly, children }: PanelProps) {
  return (
    <Card className="p-4 sm:p-6">
      {back && (
        <Link to={back.to} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline">
          <ArrowLeftIcon width={16} height={16} /> {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-fg">
            {title}
            {readOnly && <Badge tone="neutral">Read-only</Badge>}
          </h2>
          <p className="mt-0.5 max-w-2xl text-sm text-muted">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {search && <SearchInput {...search} />}
          {actions}
          {onAdd && (
            <Button onClick={onAdd} className="h-10! px-4!" disabled={readOnly}>
              <PlusIcon width={16} height={16} /> {addLabel}
            </Button>
          )}
        </div>
      </div>
      {filters && <div className="mt-4 flex flex-wrap items-end gap-3">{filters}</div>}
      {error && (
        <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-red-soft px-4 py-3 text-sm text-danger">
          {error}
          {onRetry && (
            <button type="button" onClick={onRetry} className="font-semibold underline">
              Retry
            </button>
          )}
        </div>
      )}
      <div className="mt-5">{children}</div>
    </Card>
  )
}

/** Active / Inactive status cell. */
export function ActiveBadge({ active }: { active: boolean }) {
  return active ? <Badge tone="ok">Active</Badge> : <Badge tone="neutral">Inactive</Badge>
}
