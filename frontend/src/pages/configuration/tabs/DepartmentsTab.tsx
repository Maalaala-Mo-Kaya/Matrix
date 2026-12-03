import { useState } from 'react'
import type { DepartmentRow } from '@/shared/api'
import { matches, useConfigList } from '@/shared/lib'
import { DataTable, FormModal, RowButton, TextInput } from '@/shared/ui'
import { useLookups } from '../model/lookupsContext'
import { applyAction, upsert } from '../model/rows'
import { useEditor } from '../model/useEditor'
import { useRecordAction } from '../model/useRecordAction'
import { ActiveBadge, Panel } from '../ui/Panel'

/**
 * Flowchart 10: unique names; Delete only when no course, teacher or room
 * priority rule refers to it, otherwise Deactivate; Reactivate is a toggle.
 */
export function DepartmentsTab() {
  const list = useConfigList<DepartmentRow>('departments')
  const { data, reload } = useLookups()
  const [query, setQuery] = useState('')

  const editor = useEditor<DepartmentRow, { name: string }>('departments', {
    noun: 'Department',
    empty: () => ({ name: '' }),
    toForm: (r) => ({ name: r.name }),
    toBody: (f) => f,
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const action = useRecordAction<DepartmentRow>('departments', {
    confirmName: true,
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  const courses = (id: string) => data?.courses.filter((c) => c.department_id === id).length ?? 0
  const teachers = (id: string) => data?.faculties.filter((f) => f.department_id === id).length ?? 0
  const rows = list.rows.filter((r) => matches(query, r.name))

  return (
    <Panel
      title="Departments"
      description="Departments own courses and teachers, and can hold room priority hours (for example TESDA in Workshop A)."
      search={{ value: query, onChange: setQuery, label: 'Search departments' }}
      onAdd={() => editor.open(null)}
      addLabel="Add department"
      error={list.error}
      onRetry={list.reload}
    >
      <DataTable
        caption="Departments"
        columns={[
          { key: 'name', header: 'Department', render: (r) => <span className="font-medium text-fg">{r.name}</span> },
          { key: 'courses', header: 'Courses', render: (r) => courses(r.id), hideOnMobile: true },
          { key: 'teachers', header: 'Teachers', render: (r) => teachers(r.id), hideOnMobile: true },
          { key: 'status', header: 'Status', render: (r) => <ActiveBadge active={r.is_active} /> },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        muted={(r) => !r.is_active}
        empty={query ? 'No department matches your search.' : 'No departments yet.'}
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
        title={editor.isNew ? 'Add department' : 'Edit department'}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
        size="sm"
      >
        <TextInput
          label="Department name"
          required
          autoFocus
          value={editor.form.name}
          onChange={(e) => editor.set('name', e.target.value)}
          error={editor.errors.name}
          placeholder="College of Computer Studies"
        />
      </FormModal>
      {action.dialog}
    </Panel>
  )
}
