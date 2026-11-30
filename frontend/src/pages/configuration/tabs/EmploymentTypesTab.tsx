import { useState } from 'react'
import type { EmploymentTypeRow } from '@/shared/api'
import { matches, useConfigList } from '@/shared/lib'
import { DataTable, FormModal, RowButton, TextInput } from '@/shared/ui'
import { useLookups } from '../model/lookupsContext'
import { applyAction, upsert } from '../model/rows'
import { useEditor } from '../model/useEditor'
import { useRecordAction } from '../model/useRecordAction'
import { Panel } from '../ui/Panel'

interface Form {
  name: string
  min_units: string
  max_units: string
}

/** Flowchart 09: teaching-load limits the engine enforces (minimum ≤ maximum, whole numbers). */
export function EmploymentTypesTab() {
  const list = useConfigList<EmploymentTypeRow>('employment-types')
  const { reload } = useLookups()
  const [query, setQuery] = useState('')

  const editor = useEditor<EmploymentTypeRow, Form>('employment-types', {
    noun: 'Employment type',
    empty: () => ({ name: '', min_units: '', max_units: '' }),
    toForm: (r) => ({ name: r.name, min_units: String(r.min_units), max_units: String(r.max_units) }),
    toBody: (f) => ({ name: f.name, min_units: f.min_units, max_units: f.max_units }),
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const action = useRecordAction<EmploymentTypeRow>('employment-types', {
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  const rows = list.rows.filter((r) => matches(query, r.name))

  return (
    <Panel
      title="Employment Types"
      description="Teaching-load limits per employment type. Schedule generation never gives a teacher more than the maximum units."
      search={{ value: query, onChange: setQuery, label: 'Search employment types' }}
      onAdd={() => editor.open(null)}
      addLabel="Add type"
      error={list.error}
      onRetry={list.reload}
    >
      <DataTable
        caption="Employment types"
        columns={[
          { key: 'name', header: 'Employment type', render: (r) => <span className="font-medium text-fg">{r.name}</span> },
          { key: 'min', header: 'Minimum units', render: (r) => r.min_units },
          { key: 'max', header: 'Maximum units', render: (r) => r.max_units },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty={query ? 'No employment type matches your search.' : 'No employment types yet.'}
        actions={(r) => (
          <>
            <RowButton onClick={() => editor.open(r)} label={`Edit ${r.name}`}>
              Edit
            </RowButton>
            <RowButton tone="danger" onClick={() => void action.request('delete', r, r.name)} label={`Delete ${r.name}`}>
              Delete
            </RowButton>
          </>
        )}
      />

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add employment type' : 'Edit employment type'}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
        size="sm"
      >
        <TextInput
          label="Name"
          required
          autoFocus
          value={editor.form.name}
          onChange={(e) => editor.set('name', e.target.value)}
          error={editor.errors.name}
          placeholder="Regular / Full-Time"
        />
        <div className="grid grid-cols-2 gap-3">
          <TextInput
            label="Minimum units"
            type="number"
            inputMode="numeric"
            min={0}
            required
            value={editor.form.min_units}
            onChange={(e) => editor.set('min_units', e.target.value)}
            error={editor.errors.min_units}
          />
          <TextInput
            label="Maximum units"
            type="number"
            inputMode="numeric"
            min={0}
            required
            value={editor.form.max_units}
            onChange={(e) => editor.set('max_units', e.target.value)}
            error={editor.errors.max_units}
          />
        </div>
        <p className="text-xs text-muted">The minimum is shown for reference; generation enforces only the maximum.</p>
      </FormModal>
      {action.dialog}
    </Panel>
  )
}
