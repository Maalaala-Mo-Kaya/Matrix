import { useState } from 'react'
import { Link } from 'react-router'
import type { ProblemItem } from '@/shared/api'
import { Badge, Card, CardHeader, CheckIcon, DataTable, RowButton, SelectInput, type BadgeTone, type Column } from '@/shared/ui'
import { fixSetupLink } from '../model/fixSetupLink'

const FIX_TONE: Record<ProblemItem['fix'], BadgeTone> = { auto: 'warn', manual: 'danger', setup: 'neutral' }
const FIX_HINT: Record<ProblemItem['fix'], string> = {
  auto: 'Auto-Fill can fill it',
  manual: 'Resolve by hand or re-generate',
  setup: 'Fix the setup data, then re-generate',
}

interface ProblemListProps {
  items: ProblemItem[]
  readOnly: boolean
  onResolve: (item: ProblemItem) => void
}

/** The open exceptions of the term (flowchart 22, 4.1): subject, block, reason and status. */
export function ProblemList({ items, readOnly, onResolve }: ProblemListProps) {
  const [reason, setReason] = useState('')
  const reasons = [...new Set(items.map((i) => i.reason))]
  const shown = reason ? items.filter((i) => i.reason === reason) : items

  const columns: Column<ProblemItem>[] = [
    {
      key: 'reason',
      header: 'Reason',
      render: (i) => (
        <span className="flex flex-col items-start gap-1">
          <Badge tone={FIX_TONE[i.fix]}>{i.reason}</Badge>
          <span className="text-xs text-muted">{FIX_HINT[i.fix]}</span>
        </span>
      ),
    },
    {
      key: 'class',
      header: 'Class',
      render: (i) =>
        i.subjectCode ? (
          <span>
            <span className="font-semibold text-fg">{i.subjectCode}</span>
            {i.sessionType && <span className="ml-1 text-muted">{i.sessionType === 'lab' ? 'Lab' : 'Lecture'}</span>}
            <span className="block text-xs text-muted">{i.subjectTitle}</span>
          </span>
        ) : (
          <span className="text-muted">Whole block</span>
        ),
    },
    { key: 'block', header: 'Block', render: (i) => i.blockName ?? '—' },
    {
      key: 'detail',
      header: 'Details',
      hideOnMobile: true,
      className: 'max-w-md',
      render: (i) => (
        <span className="text-sm text-muted">
          {i.slot && (
            <span className="block font-medium text-fg">
              {i.slot.day} {i.slot.start}–{i.slot.end}
              {i.slot.roomName && ` · ${i.slot.roomName}`}
            </span>
          )}
          {i.detail}
        </span>
      ),
    },
  ]

  return (
    <Card aria-labelledby="problem-list-title" className="p-4 sm:p-6">
      <CardHeader
        titleId="problem-list-title"
        title="Problem / Conflict Report"
        description={items.length === 0 ? 'Nothing is open for this term.' : `${items.length} open ${items.length === 1 ? 'problem' : 'problems'}`}
        action={
          reasons.length > 1 ? (
            <SelectInput
              label="Reason"
              className="w-48 [&_label]:sr-only"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="All reasons"
              options={reasons.map((r) => ({ value: r, label: r }))}
            />
          ) : undefined
        }
      />
      <div className="mt-5">
        {items.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl bg-ok-soft px-4 py-3 text-sm text-fg">
            <CheckIcon width={18} height={18} className="text-ok" aria-hidden="true" />
            No open problems. The schedule is ready to finalize.
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={shown}
            rowKey={(i) => i.id}
            caption="Open problems"
            empty="No problem matches the filter."
            actions={
              readOnly
                ? undefined
                : (i) =>
                    i.fix === 'setup' ? (
                      <Link to={fixSetupLink(i.reason).to} className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-semibold text-accent hover:bg-accent-soft">
                        {fixSetupLink(i.reason).label}
                      </Link>
                    ) : (
                      <RowButton onClick={() => onResolve(i)} label={`Resolve ${i.subjectCode ?? ''} ${i.blockName ?? ''}`}>
                        Resolve
                      </RowButton>
                    )
            }
          />
        )}
      </div>
    </Card>
  )
}
