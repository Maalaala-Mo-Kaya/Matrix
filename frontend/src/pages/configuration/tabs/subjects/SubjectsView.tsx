import { useState } from 'react'
import { Link } from 'react-router'
import type { SubjectRow } from '@/shared/api'
import { matches, useConfigList } from '@/shared/lib'
import { Button, buttonClassName, Checkbox, CheckboxGroup, DataTable, FormModal, RowButton, SelectInput, TextInput, UploadIcon } from '@/shared/ui'
import { nameOf, useLookups } from '../../model/lookupsContext'
import { applyAction, upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { useRecordAction } from '../../model/useRecordAction'
import { ActiveBadge, Panel } from '../../ui/Panel'
import { TeacherPriorityModal } from './TeacherPriorityModal'
import { UnitRulesModal } from './UnitRulesModal'

interface Form {
  code: string
  title: string
  lecture_units: string
  lab_units: string
  all_semesters: boolean
  semester_type_ids: string[]
  lecture_room_type_id: string
  lab_room_type_id: string
  lecture_sessions: string
  lab_sessions: string
  department_id: string
}

const empty = (): Form => ({
  code: '',
  title: '',
  lecture_units: '3',
  lab_units: '0',
  all_semesters: false,
  semester_type_ids: [],
  lecture_room_type_id: '',
  lab_room_type_id: '',
  lecture_sessions: '',
  lab_sessions: '',
  department_id: '',
})

/**
 * Flowchart 13: subjects with units, teachable semesters, room types and
 * sessions; the teacher priority ranking; the unit rules; and the bulk
 * upload (flowchart 14). Subjects are deactivated, never deleted.
 */
export function SubjectsView() {
  const list = useConfigList<SubjectRow>('subjects')
  const { data, reload } = useLookups()
  const [query, setQuery] = useState('')
  const [rankFor, setRankFor] = useState<SubjectRow | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)

  const editor = useEditor<SubjectRow, Form>('subjects', {
    noun: 'Subject',
    empty,
    toForm: (r) => ({
      code: r.code,
      title: r.title,
      lecture_units: String(r.lecture_units),
      lab_units: String(r.lab_units),
      all_semesters: r.all_semesters,
      semester_type_ids: r.semester_type_ids,
      lecture_room_type_id: r.lecture_room_type_id ?? '',
      lab_room_type_id: r.lab_room_type_id ?? '',
      lecture_sessions: r.lecture_sessions === null ? '' : String(r.lecture_sessions),
      lab_sessions: r.lab_sessions === null ? '' : String(r.lab_sessions),
      department_id: r.department_id ?? '',
    }),
    toBody: (f) => ({ ...f }),
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const action = useRecordAction<SubjectRow>('subjects', {
    confirmName: true,
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  const types = data?.semester_types ?? []
  const semesters = (r: SubjectRow) =>
    r.all_semesters ? 'All' : r.semester_type_ids.map((id) => types.find((t) => t.id === id)?.code ?? '?').join(', ') || '—'
  const roomType = (id: string | null) => (id ? nameOf(data?.room_types, id, (t) => t.name) : 'Any')
  const rows = list.rows.filter((r) => matches(query, r.code, r.title)).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
  const roomTypeOptions = (data?.room_types ?? []).map((t) => ({ value: t.id, label: t.name }))

  return (
    <Panel
      title="Subjects & Units"
      description="Subjects with their lecture and lab units, the semesters they are taught in, and the room types their sessions need."
      search={{ value: query, onChange: setQuery, label: 'Search subjects' }}
      onAdd={() => editor.open(null)}
      addLabel="Add subject"
      actions={
        <>
          <Button variant="secondary" onClick={() => setRulesOpen(true)}>
            Unit rules
          </Button>
          <Link to="?tab=subjects&view=upload" className={buttonClassName('secondary')}>
            <UploadIcon width={16} height={16} /> Bulk upload
          </Link>
        </>
      }
      error={list.error}
      onRetry={list.reload}
    >
      <DataTable
        caption="Subjects"
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-semibold whitespace-nowrap text-fg">{r.code}</span> },
          { key: 'title', header: 'Descriptive title', render: (r) => r.title },
          { key: 'units', header: 'Lec / Lab', render: (r) => `${r.lecture_units} / ${r.lab_units}`, className: 'whitespace-nowrap' },
          { key: 'sem', header: 'Semesters', render: (r) => semesters(r), hideOnMobile: true },
          {
            key: 'rooms',
            header: 'Room types',
            render: (r) => (
              <span className="text-xs">
                {roomType(r.lecture_room_type_id)}
                {r.lab_units > 0 && ` · Lab: ${roomType(r.lab_room_type_id)}`}
              </span>
            ),
            hideOnMobile: true,
          },
          { key: 'status', header: 'Status', render: (r) => <ActiveBadge active={r.is_active} /> },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        muted={(r) => !r.is_active}
        empty={query ? 'No subject matches your search.' : 'No subjects yet. Add one or use Bulk upload.'}
        actions={(r) => (
          <>
            <RowButton onClick={() => editor.open(r)} label={`Edit ${r.code}`}>
              Edit
            </RowButton>
            <RowButton tone="muted" onClick={() => setRankFor(r)} label={`Teacher priority for ${r.code}`}>
              Teachers
            </RowButton>
            {r.is_active ? (
              <RowButton tone="danger" onClick={() => void action.request('deactivate', r, r.code)} label={`Deactivate ${r.code}`}>
                Deactivate
              </RowButton>
            ) : (
              <RowButton onClick={() => void action.request('reactivate', r, r.code)} label={`Reactivate ${r.code}`}>
                Reactivate
              </RowButton>
            )}
          </>
        )}
      />

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add subject' : `Edit ${editor.row?.code ?? 'subject'}`}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
        size="lg"
      >
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <TextInput label="Subject code" required autoFocus value={editor.form.code} onChange={(e) => editor.set('code', e.target.value.toUpperCase())} error={editor.errors.code} placeholder="IT101" />
          <TextInput label="Descriptive title" required value={editor.form.title} onChange={(e) => editor.set('title', e.target.value)} error={editor.errors.title} placeholder="Introduction to Computing" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <TextInput label="Lecture units" type="number" min={0} required value={editor.form.lecture_units} onChange={(e) => editor.set('lecture_units', e.target.value)} error={editor.errors.lecture_units} />
          <TextInput label="Lab units" type="number" min={0} required value={editor.form.lab_units} onChange={(e) => editor.set('lab_units', e.target.value)} error={editor.errors.lab_units} />
          <TextInput
            label="Lecture sessions / week"
            type="number"
            min={1}
            max={6}
            value={editor.form.lecture_sessions}
            onChange={(e) => editor.set('lecture_sessions', e.target.value)}
            error={editor.errors.lecture_sessions}
            placeholder="Default"
          />
          <TextInput
            label="Lab sessions / week"
            type="number"
            min={1}
            max={6}
            value={editor.form.lab_sessions}
            onChange={(e) => editor.set('lab_sessions', e.target.value)}
            error={editor.errors.lab_sessions}
            placeholder="Default"
          />
        </div>
        <p className="-mt-1 text-xs text-muted">By default each total is split into two sessions on paired days; set 1 to keep a class whole (for example PE).</p>

        <div className="border-t border-line pt-4">
          <Checkbox
            label="Taught in all semester types"
            description="Includes semester types added later."
            checked={editor.form.all_semesters}
            onChange={(e) => editor.set('all_semesters', e.target.checked)}
          />
          {!editor.form.all_semesters && (
            <div className="mt-3">
              <CheckboxGroup
                legend="Or only in"
                columns={3}
                options={types.filter((t) => t.is_active || editor.form.semester_type_ids.includes(t.id)).map((t) => ({ value: t.id, label: t.name }))}
                value={editor.form.semester_type_ids}
                onChange={(v) => editor.set('semester_type_ids', v)}
                error={editor.errors.semester_type_ids}
              />
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <SelectInput label="Lecture room type" value={editor.form.lecture_room_type_id} onChange={(e) => editor.set('lecture_room_type_id', e.target.value)} placeholder="Any room type" options={roomTypeOptions} />
          <SelectInput
            label="Lab room type"
            value={editor.form.lab_room_type_id}
            onChange={(e) => editor.set('lab_room_type_id', e.target.value)}
            placeholder="Any room type"
            options={roomTypeOptions}
            disabled={editor.form.lab_units === '0' || editor.form.lab_units === ''}
          />
          <SelectInput
            label="Department (optional)"
            value={editor.form.department_id}
            onChange={(e) => editor.set('department_id', e.target.value)}
            placeholder="No department"
            options={(data?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))}
            hint="Teachers of this department are tried first among unranked teachers."
          />
        </div>
        {!editor.isNew && editor.row && !editor.row.department_id && (
          <p className="text-xs text-muted">
            <span className="font-semibold text-fg">Tip</span> Subjects created by bulk upload have no department or room types until you set them here.
          </p>
        )}
      </FormModal>

      <TeacherPriorityModal subject={rankFor} onClose={() => setRankFor(null)} />
      {rulesOpen && <UnitRulesModal onClose={() => setRulesOpen(false)} />}
      {action.dialog}
    </Panel>
  )
}
