import { useState } from 'react'
import type { NamedRow } from '@/shared/api'
import { matches, useConfigList } from '@/shared/lib'
import { DataTable, FormModal, RowButton, TextInput } from '@/shared/ui'
import { useLookups } from '../model/lookupsContext'
import { applyAction, upsert } from '../model/rows'
import { useEditor } from '../model/useEditor'
import { useRecordAction } from '../model/useRecordAction'
import { Panel } from '../ui/Panel'

/** Flowchart 06: immediate-save CRUD; names are unique; a building used by rooms cannot be deleted. */
export function BuildingsTab() {
  const list = useConfigList<NamedRow>('buildings')
  const { data, reload } = useLookups()
  const [query, setQuery] = useState('')

  const editor = useEditor<NamedRow, { name: string }>('buildings', {
    noun: 'Building',
    empty: () => ({ name: '' }),
    toForm: (r) => ({ name: r.name }),
    toBody: (f) => f,
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const action = useRecordAction<NamedRow>('buildings', {
    cascadeDelete: true,
    confirmName: true,
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  const roomCount = (id: string) => data?.rooms.filter((r) => r.building_id === id).length ?? 0
  const rows = list.rows.filter((r) => matches(query, r.name))

  return (
    <Panel
      title="Buildings"
      description="Campus buildings. Rooms belong to a building. Deleting a building removes its rooms, and their scheduled slots move to Problem Reports."
      search={{ value: query, onChange: setQuery, label: 'Search buildings' }}
      onAdd={() => editor.open(null)}
      addLabel="Add building"
      error={list.error}
      onRetry={list.reload}
    >
      <DataTable
        caption="Buildings"
        columns={[
          { key: 'name', header: 'Building', render: (r) => <span className="font-medium text-fg">{r.name}</span> },
          { key: 'rooms', header: 'Rooms', render: (r) => roomCount(r.id) },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty={query ? 'No building matches your search.' : 'No buildings yet. Add the first one.'}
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
        title={editor.isNew ? 'Add building' : 'Edit building'}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
        size="sm"
      >
        <TextInput
          label="Building name"
          required
          autoFocus
          value={editor.form.name}
          onChange={(e) => editor.set('name', e.target.value)}
          error={editor.errors.name}
          placeholder="Main Building"
        />
      </FormModal>
      {action.dialog}
    </Panel>
  )
}
