import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Badge } from './Badge'
import { Button } from './Button'
import { Section, SectionHeader } from './Card'
import { ArrowLeftIcon, PlusIcon } from './icons'
import { useReadOnlyScope } from './ReadOnlyContext'
import { SearchInput } from './SearchInput'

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
 * One Configuration tab as one Section: the title and description, a toolbar row
 * (left: search; right: other buttons, then the primary Add), a filter row, then the body. A DataTable body sits flush to the edges.
 */
export function Panel({ title, description, back, search, onAdd, addLabel = 'Add', actions, filters, error, onRetry, readOnly: termReadOnly, inset, children }: PanelProps) {
  const roleReadOnly = useReadOnlyScope()
  const readOnly = termReadOnly || roleReadOnly
  return (
    <Section className="overflow-hidden">
      <div className="px-4 pt-4 sm:px-6 sm:pt-6">
        {back && (
          <Link to={back.to} className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
            <ArrowLeftIcon width={16} height={16} /> {back.label}
          </Link>
        )}
        <div className="min-w-0 max-w-3xl">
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
        {(search || actions || onAdd) && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {search && <SearchInput {...search} />}
            {/* Other buttons first, the primary Add last, always on the right. */}
            {(actions || onAdd) && (
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto sm:justify-end">
                {actions}
                {onAdd && (
                  <Button onClick={onAdd} disabled={readOnly}>
                    <PlusIcon width={16} height={16} /> {addLabel}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {filters && <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">{filters}</div>}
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
