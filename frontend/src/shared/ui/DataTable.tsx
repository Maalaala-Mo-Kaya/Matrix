import type { ReactNode } from 'react'
import { Skeleton } from './Card'

export interface Column<T> {
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
  className?: string
  /** Hide on narrow screens (below md). */
  hideOnMobile?: boolean
}

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  loading?: boolean
  /** Shown when there are no rows. */
  empty: ReactNode
  /** Buttons at the end of each row. */
  actions?: (row: T) => ReactNode
  /** Dims a row (for example an inactive record). */
  muted?: (row: T) => boolean
  caption: string
}

/** Responsive table: scrolls sideways on small screens, with a sticky header. */
export function DataTable<T>({ columns, rows, rowKey, loading, empty, actions, muted, caption }: DataTableProps<T>) {
  const hide = (c: Column<T>) => (c.hideOnMobile ? 'hidden md:table-cell' : '')
  return (
    <div className="relative overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-2 text-xs font-semibold tracking-wide text-muted uppercase">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`px-4 py-3 whitespace-nowrap ${hide(c)} ${c.className ?? ''}`}>
                {c.header}
              </th>
            ))}
            {actions && (
              <th scope="col" className="px-4 py-3 text-right">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {loading && rows.length === 0
            ? Array.from({ length: 4 }, (_, i) => (
                <tr key={i}>
                  <td colSpan={columns.length + (actions ? 1 : 0)} className="px-4 py-3">
                    <Skeleton className="h-6" />
                  </td>
                </tr>
              ))
            : rows.map((row) => (
                <tr key={rowKey(row)} className={`transition hover:bg-surface-2/60 ${muted?.(row) ? 'text-muted' : ''}`}>
                  {columns.map((c) => (
                    <td key={c.key} className={`px-4 py-3 align-middle ${hide(c)} ${c.className ?? ''}`}>
                      {c.render(row)}
                    </td>
                  ))}
                  {actions && (
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">{actions(row)}</div>
                    </td>
                  )}
                </tr>
              ))}
          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={columns.length + (actions ? 1 : 0)} className="px-4 py-10 text-center text-sm text-muted">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

const TONE = {
  default: 'text-accent hover:bg-accent-soft',
  danger: 'text-danger hover:bg-brand-red-soft',
  muted: 'text-muted hover:bg-surface-2 hover:text-fg',
}

/** Compact text button for table rows. */
export function RowButton({
  children,
  onClick,
  tone = 'default',
  disabled,
  label,
}: {
  children: ReactNode
  onClick: () => void
  tone?: keyof typeof TONE
  disabled?: boolean
  /** Accessible name when the visible text is not enough, for example "Edit CS12A". */
  label?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`h-8 rounded-lg px-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${TONE[tone]}`}
    >
      {children}
    </button>
  )
}
