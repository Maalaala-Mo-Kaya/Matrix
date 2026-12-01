import type { CheckedRow } from '@/shared/api'
import { Badge, INPUT_CLASS, RowButton, type BadgeTone } from '@/shared/ui'

export interface StagingColumn {
  key: string
  label: string
  /** Tailwind width class for the column. */
  width?: string
}

interface StagingTableProps {
  columns: StagingColumn[]
  rows: CheckedRow[]
  onEdit: (rowId: string, key: string, value: string) => void
  onDelete: (rowId: string) => void
  onReview: (rowId: string, reviewed: boolean) => void
  /** Offered when a row matches an existing subject (curriculum upload only). */
  onUseExisting?: (rowId: string, use: boolean) => void
}

const tone = (badge: string, severity: string): BadgeTone =>
  badge === 'Clean / Verified' ? 'ok' : severity === 'block' ? 'danger' : severity === 'review' ? 'warn' : 'neutral'

/**
 * The staging table of a bulk upload (flowchart 14 and 15A). Every cell is
 * editable; flags show as badges with their reason, and a flagged cell is
 * outlined. The system never fixes a row by itself.
 */
export function StagingTable({ columns, rows, onEdit, onDelete, onReview, onUseExisting }: StagingTableProps) {
  return (
    <div className="relative -mx-4 overflow-x-auto border-y border-line sm:-mx-6">
      <table className="w-full min-w-[60rem] border-collapse text-left text-sm">
        <caption className="sr-only">Uploaded rows to review</caption>
        <thead className="border-b border-line bg-surface text-sm font-semibold text-muted">
          <tr>
            <th scope="col" className="w-10 px-3 py-3">
              #
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`px-2 py-3 ${c.width ?? ''}`}>
                {c.label}
              </th>
            ))}
            <th scope="col" className="min-w-64 px-3 py-3">
              Status
            </th>
            <th scope="col" className="px-3 py-3 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row, index) => {
            const flagged = new Set(row.flags.filter((f) => f.severity !== 'info').map((f) => f.field))
            const hasReview = row.flags.some((f) => f.severity === 'review')
            const canUseExisting = onUseExisting && row.flags.some((f) => f.badge === 'Duplicate Code') && !row.flags.some((f) => f.badge === 'Code-Title Mismatch' || f.badge === 'Semester Not Offered')
            const shown = row.flags.length === 0 ? [{ badge: 'Clean / Verified', severity: 'info', message: 'Ready to save.' }] : row.flags
            return (
              <tr key={row.row_id} className={row.ready ? '' : 'bg-brand-red-soft/30'}>
                <td className="px-3 py-2 align-top text-xs text-muted">{index + 1}</td>
                {columns.map((c) => (
                  <td key={c.key} className="px-2 py-2 align-top">
                    <input
                      aria-label={`Row ${index + 1} ${c.label}`}
                      aria-invalid={flagged.has(c.key) || undefined}
                      value={row.values[c.key] ?? ''}
                      onChange={(e) => onEdit(row.row_id, c.key, e.target.value)}
                      className={`${INPUT_CLASS} h-9 px-2.5 text-[13px]`}
                    />
                  </td>
                ))}
                <td className="px-3 py-2 align-top">
                  <ul className="space-y-1">
                    {shown.map((f, i) => (
                      <li key={i} className="flex flex-col items-start gap-0.5">
                        <Badge tone={tone(f.badge, f.severity)}>{f.badge}</Badge>
                        {f.badge !== 'Clean / Verified' && <span className="text-xs text-muted">{f.message}</span>}
                      </li>
                    ))}
                    {(row.reviewed || row.use_existing) && (
                      <li>
                        <Badge tone="ok">{row.use_existing ? 'Using existing subject' : 'Reviewed'}</Badge>
                      </li>
                    )}
                  </ul>
                </td>
                <td className="px-3 py-2 text-right align-top whitespace-nowrap">
                  <div className="inline-flex flex-col items-end gap-1">
                    {canUseExisting && (
                      <RowButton onClick={() => onUseExisting(row.row_id, !row.use_existing)}>{row.use_existing ? 'Undo use existing' : 'Use existing'}</RowButton>
                    )}
                    {hasReview && !row.use_existing && (
                      <RowButton tone="muted" onClick={() => onReview(row.row_id, !row.reviewed)}>
                        {row.reviewed ? 'Undo reviewed' : 'Mark reviewed'}
                      </RowButton>
                    )}
                    <RowButton tone="danger" onClick={() => onDelete(row.row_id)} label={`Delete row ${index + 1}`}>
                      Delete row
                    </RowButton>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
