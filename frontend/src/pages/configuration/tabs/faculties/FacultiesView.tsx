import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError, configApi, type FacultyRow } from '@/shared/api'
import { errorMessage, matches, useConfigList } from '@/shared/lib'
import { Badge, buttonClassName, DataTable, RowButton, SelectInput, UploadIcon, useToast } from '@/shared/ui'
import { nameOf, useLookups } from '../../model/lookupsContext'
import { applyAction, upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { useRecordAction } from '../../model/useRecordAction'
import { useScheduleCsv } from '../../model/useScheduleCsv'
import { ActiveBadge, Panel } from '../../ui/Panel'
import { DepartureModal } from './DepartureModal'
import { emptyFacultyForm, facultyToBody, facultyToForm, type FacultyForm } from './facultyForm'
import { FacultyFormModal } from './FacultyFormModal'

/**
 * Flowchart 15: teacher profiles. Teachers are never deleted. Deactivating a
 * teacher with slots in a non-archived term opens Faculty Departure; with no
 * slots it is immediate. Reactivate is a direct toggle.
 */
export function FacultiesView() {
  const list = useConfigList<FacultyRow>('faculties')
  const { data, reload } = useLookups()
  const toast = useToast()
  const exportFile = useScheduleCsv('faculties')
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [departing, setDeparting] = useState<{ row: FacultyRow; slots: number } | null>(null)

  const editor = useEditor<FacultyRow, FacultyForm>('faculties', {
    noun: 'Teacher',
    empty: emptyFacultyForm,
    toForm: facultyToForm,
    toBody: facultyToBody,
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const reactivate = useRecordAction<FacultyRow>('faculties', {
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  async function deactivate(row: FacultyRow) {
    try {
      const updated = await configApi.setActive<FacultyRow>('faculties', row.id, false)
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
      toast.success(`${row.name} deactivated.`)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'FACULTY_HAS_SLOTS') {
        setDeparting({ row, slots: Number(error.data.slotCount) || 0 })
        return
      }
      toast.error(errorMessage(error))
    }
  }

  const incomplete = (r: FacultyRow) => !r.department_id || !r.employment_type_id
  const levels = (r: FacultyRow) => (r.levels_taught.includes('all') ? 'All levels' : r.levels_taught.map((id) => nameOf(data?.programs, id, (p) => p.name)).join(', '))
  const skills = (r: FacultyRow) => (r.can_teach_all ? 'All subjects' : `${r.subject_ids.length} subject${r.subject_ids.length === 1 ? '' : 's'}`)
  const rows = list.rows
    .filter((r) => (!department || r.department_id === department) && matches(query, r.name))
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <Panel
      title="Faculties"
      description="Teacher profiles: department, employment type, the levels and subjects each can teach, and preferred hours."
      search={{ value: query, onChange: setQuery, label: 'Search teachers' }}
      onAdd={() => editor.open(null)}
      addLabel="Add teacher"
      actions={
        <Link to="?tab=faculties&view=upload" className={buttonClassName('secondary')}>
          <UploadIcon width={16} height={16} /> Bulk upload
        </Link>
      }
      error={list.error}
      onRetry={list.reload}
      filters={
        <SelectInput
          label="Department"
          className="w-full sm:w-72"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          placeholder="All departments"
          options={(data?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))}
        />
      }
    >
      <DataTable
        caption="Teachers"
        columns={[
          {
            key: 'name',
            header: 'Teacher',
            render: (r) => (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="font-medium text-fg">{r.name}</span>
                {incomplete(r) && <Badge tone="warn">Incomplete</Badge>}
              </span>
            ),
          },
          { key: 'dept', header: 'Department', render: (r) => nameOf(data?.departments, r.department_id, (d) => d.name), hideOnMobile: true },
          { key: 'emp', header: 'Employment', render: (r) => nameOf(data?.employment_types, r.employment_type_id, (e) => e.name), hideOnMobile: true },
          { key: 'levels', header: 'Levels', render: levels, hideOnMobile: true },
          { key: 'skills', header: 'Can teach', render: skills },
          { key: 'status', header: 'Status', render: (r) => <ActiveBadge active={r.is_active} /> },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        muted={(r) => !r.is_active}
        empty={query || department ? 'No teacher matches.' : 'No teachers yet. Add one or use Bulk upload.'}
        actions={(r) => (
          <>
            <RowButton onClick={() => editor.open(r)} label={`Edit ${r.name}`}>
              Edit
            </RowButton>
            <RowButton tone="success" readsOnly onClick={() => void exportFile.run(r.id, r.name)} label={`Export schedule of ${r.name}`}>
              Export
            </RowButton>
            {r.is_active ? (
              <RowButton tone="danger" onClick={() => void deactivate(r)} label={`Deactivate ${r.name}`}>
                Deactivate
              </RowButton>
            ) : (
              <RowButton onClick={() => void reactivate.request('reactivate', r, r.name)} label={`Reactivate ${r.name}`}>
                Reactivate
              </RowButton>
            )}
          </>
        )}
      />

      <FacultyFormModal editor={editor} />
      <DepartureModal
        target={departing}
        onClose={() => setDeparting(null)}
        onDeparted={(row) => {
          list.setRows((rows) => upsert(rows, row))
          reload()
        }}
      />
      {reactivate.dialog}
      {exportFile.dialog}
    </Panel>
  )
}
