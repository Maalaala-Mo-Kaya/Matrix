import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeftIcon, Badge, Button, PlusIcon, SearchInput, Section, SectionHeader } from '@/shared/ui'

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
  /** True when the body is not a flush table: adds the section's side padding. */
  inset?: boolean
  children: ReactNode
}

/**
 * One Configuration tab as one Section: a header row (title, search, actions),
 * optional filters, then the body. A DataTable body sits flush to the edges.
 */
export function Panel({ title, description, back, search, onAdd, addLabel = 'Add', actions, filters, error, onRetry, readOnly, inset, children }: PanelProps) {
  return (
    <Section className="overflow-hidden">
      <div className="px-4 pt-4 sm:px-6 sm:pt-6">
        {back && (
          <Link to={back.to} className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
            <ArrowLeftIcon width={16} height={16} /> {back.label}
          </Link>
        )}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 lg:max-w-xl">
            <SectionHeader
              title={
                <>
                  {title}
                  {readOnly && (
                    <span className="ml-3 align-middle text-base font-normal">
                      <Badge tone="neutral">Read-only</Badge>
                    </span>
                  )}
                </>
              }
              description={description}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {search && <SearchInput {...search} />}
            {actions}
            {onAdd && (
              <Button onClick={onAdd} disabled={readOnly}>
                <PlusIcon width={16} height={16} /> {addLabel}
              </Button>
            )}
          </div>
        </div>
        {filters && <div className="mt-4 flex flex-wrap items-end gap-3">{filters}</div>}
        {error && (
          <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-red-soft px-4 py-3 text-sm text-danger">
            {error}
            {onRetry && (
              <button type="button" onClick={onRetry} className="font-semibold underline">
                Retry
              </button>
            )}
          </div>
        )}
      </div>
      <div className={inset ? 'mt-5 px-4 pb-4 sm:px-6 sm:pb-6' : 'mt-5'}>{children}</div>
    </Section>
  )
}

/** Active / Inactive status cell. */
export function ActiveBadge({ active }: { active: boolean }) {
  return active ? <Badge tone="ok">Active</Badge> : <Badge tone="neutral">Inactive</Badge>
}
