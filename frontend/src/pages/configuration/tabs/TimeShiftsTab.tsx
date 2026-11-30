import { useState } from 'react'
import type { TimeShiftRow } from '@/shared/api'
import { matches, useConfigList } from '@/shared/lib'
import { DataTable, FormModal, RowButton, TextInput } from '@/shared/ui'
import { useLookups } from '../model/lookupsContext'
import { applyAction, formatTime, upsert } from '../model/rows'
import { useEditor } from '../model/useEditor'
import { useRecordAction } from '../model/useRecordAction'
import { Panel } from '../ui/Panel'

interface Form {
  name: string
  start_time: string
  end_time: string
}

/** Flowchart 08: named shifts a block can prefer; the end is later than the start. */
export function TimeShiftsTab() {
  const list = useConfigList<TimeShiftRow>('time-shifts')
  const { reload } = useLookups()
  const [query, setQuery] = useState('')

  const editor = useEditor<TimeShiftRow, Form>('time-shifts', {
    noun: 'Time shift',
    empty: () => ({ name: '', start_time: '', end_time: '' }),
    toForm: (r) => ({ name: r.name, start_time: r.start_time, end_time: r.end_time }),
    toBody: (f) => ({ ...f }),
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const action = useRecordAction<TimeShiftRow>('time-shifts', {
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  const rows = list.rows.filter((r) => matches(query, r.name))

  return (
    <Panel
      title="Time Shifts"
      description="Preferred class hours a block can follow, such as Morning or Evening. A shift used by blocks cannot be deleted."
      search={{ value: query, onChange: setQuery, label: 'Search shifts' }}
      onAdd={() => editor.open(null)}
      addLabel="Add shift"
      error={list.error}
      onRetry={list.reload}
    >
      <DataTable
        caption="Time shifts"
        columns={[
          { key: 'name', header: 'Shift', render: (r) => <span className="font-medium text-fg">{r.name}</span> },
          { key: 'start', header: 'Starts', render: (r) => formatTime(r.start_time) },
          { key: 'end', header: 'Ends', render: (r) => formatTime(r.end_time) },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty={query ? 'No shift matches your search.' : 'No time shifts yet.'}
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
        title={editor.isNew ? 'Add time shift' : 'Edit time shift'}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
        size="sm"
      >
        <TextInput label="Shift name" required autoFocus value={editor.form.name} onChange={(e) => editor.set('name', e.target.value)} error={editor.errors.name} placeholder="Morning" />
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Start time" type="time" required value={editor.form.start_time} onChange={(e) => editor.set('start_time', e.target.value)} error={editor.errors.start_time} />
          <TextInput label="End time" type="time" required value={editor.form.end_time} onChange={(e) => editor.set('end_time', e.target.value)} error={editor.errors.end_time} />
        </div>
      </FormModal>
      {action.dialog}
    </Panel>
  )
}
