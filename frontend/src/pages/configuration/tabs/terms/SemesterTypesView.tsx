import { useState } from 'react'
import type { SemesterTypeRow } from '@/shared/api'
import { matches, useConfigList } from '@/shared/lib'
import { DataTable, FormModal, RowButton, TextInput } from '@/shared/ui'
import { useLookups } from '../../model/lookupsContext'
import { applyAction, upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { useRecordAction } from '../../model/useRecordAction'
import { ActiveBadge, Panel } from '../../ui/Panel'

interface Form {
  name: string
  code: string
  sort_order: string
  aliases: string
}

/**
 * Flowchart 05A: the semester list (1st, 2nd, Summer…). The code goes into
 * block names and cannot change; the order decides which term is newer; the
 * other words help bulk upload read prospectus headings.
 */
export function SemesterTypesView() {
  const list = useConfigList<SemesterTypeRow>('semester-types')
  const { reload } = useLookups()
  const [query, setQuery] = useState('')

  const editor = useEditor<SemesterTypeRow, Form>('semester-types', {
    noun: 'Semester type',
    empty: () => ({ name: '', code: '', sort_order: '', aliases: '' }),
    toForm: (r) => ({ name: r.name, code: r.code, sort_order: String(r.sort_order), aliases: r.aliases }),
    toBody: (f) => ({ ...f }),
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const action = useRecordAction<SemesterTypeRow>('semester-types', {
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  const rows = [...list.rows].sort((a, b) => a.sort_order - b.sort_order).filter((r) => matches(query, r.name, r.code, r.aliases))

  return (
    <Panel
      title="Semester Types"
      back={{ to: '?tab=terms', label: 'Semester / Terms' }}
      description="The semesters a school year can have. A deactivated type is hidden from new terms and blocks; existing ones keep it."
      search={{ value: query, onChange: setQuery, label: 'Search semester types' }}
      onAdd={() => editor.open(null)}
      addLabel="Add semester type"
      error={list.error}
      onRetry={list.reload}
    >
      <DataTable
        caption="Semester types"
        columns={[
          { key: 'order', header: 'Order', render: (r) => r.sort_order, className: 'w-16' },
          { key: 'name', header: 'Semester', render: (r) => <span className="font-medium text-fg">{r.name}</span> },
          { key: 'code', header: 'Code', render: (r) => <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{r.code}</code> },
          { key: 'aliases', header: 'Other words', render: (r) => r.aliases || '—', hideOnMobile: true },
          { key: 'status', header: 'Status', render: (r) => <ActiveBadge active={r.is_active} /> },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        muted={(r) => !r.is_active}
        empty="No semester types yet."
        actions={(r) => (
          <>
            <RowButton onClick={() => editor.open(r)} label={`Edit ${r.name}`}>
              Edit
            </RowButton>
            {r.is_active ? (
              <RowButton tone="danger" onClick={() => void action.request('deactivate', r, r.name)} label={`Deactivate ${r.name}`}>
                Deactivate
              </RowButton>
            ) : (
              <RowButton onClick={() => void action.request('reactivate', r, r.name)} label={`Reactivate ${r.name}`}>
                Reactivate
              </RowButton>
            )}
            <RowButton tone="danger" onClick={() => void action.request('delete', r, r.name)} label={`Delete ${r.name}`}>
              Delete
            </RowButton>
          </>
        )}
      />

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add semester type' : 'Edit semester type'}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
      >
        <TextInput label="Semester name" required autoFocus value={editor.form.name} onChange={(e) => editor.set('name', e.target.value)} error={editor.errors.name} placeholder="2nd Semester" />
        <div className="grid grid-cols-2 gap-3">
          <TextInput
            label="Semester code"
            required
            maxLength={3}
            value={editor.form.code}
            onChange={(e) => editor.set('code', e.target.value.toUpperCase())}
            error={editor.errors.code}
            disabled={!editor.isNew}
            hint={editor.isNew ? '1–3 characters, used in block names (CS12C). Fixed once saved.' : 'The code cannot change.'}
          />
          <TextInput
            label="Order in the year"
            required
            type="number"
            min={1}
            value={editor.form.sort_order}
            onChange={(e) => editor.set('sort_order', e.target.value)}
            error={editor.errors.sort_order}
            hint="1 = first. Decides which term is newer."
          />
        </div>
        <TextInput
          label="Other words (optional)"
          value={editor.form.aliases}
          onChange={(e) => editor.set('aliases', e.target.value)}
          error={editor.errors.aliases}
          placeholder="SECOND, 2ND"
          hint="Comma-separated words a prospectus uses for this semester; bulk upload matches headings with them."
        />
      </FormModal>
      {action.dialog}
    </Panel>
  )
}
