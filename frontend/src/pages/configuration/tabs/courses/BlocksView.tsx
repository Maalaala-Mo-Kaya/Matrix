import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError, configApi, type BlockRow } from '@/shared/api'
import { errorMessage, matches, useConfigList } from '@/shared/lib'
import { Button, Checkbox, DataTable, FormModal, RowButton, SegmentedChoice, SelectInput, TextInput, useToast } from '@/shared/ui'
import { nameOf, useLookups } from '../../model/lookupsContext'
import { applyAction, formatTime, upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { useRecordAction } from '../../model/useRecordAction'
import { useScheduleCsv } from '../../model/useScheduleCsv'
import { ActiveBadge, Panel } from '../../ui/Panel'

type ShiftMode = 'none' | 'shift' | 'custom'
interface Form {
  course_id: string
  year_level: string
  semester_type_id: string
  headcount: string
  merge_eligible: boolean
  shift_mode: ShiftMode
  time_shift_id: string
  custom_start: string
  custom_end: string
}

/**
 * Flowchart 12: blocks (sections) of a course. The system builds the name
 * (course code + year + semester code + letter, e.g. CS12C). A block with no
 * headcount is not configured yet. Blocks are deactivated, never deleted.
 */
export function BlocksView() {
  const list = useConfigList<BlockRow>('blocks')
  const { data } = useLookups()
  const toast = useToast()
  const exportFile = useScheduleCsv('blocks')
  const [params, setParams] = useSearchParams()
  const courseFilter = params.get('course') ?? ''
  const [pickedDepartment, setDepartment] = useState('')
  const [query, setQuery] = useState('')
  const [severalOpen, setSeveralOpen] = useState(false)

  const courses = data?.courses ?? []
  const course = (id: string) => courses.find((c) => c.id === id)
  // With a course picked, the department filter shows that course's department.
  const department = pickedDepartment || course(courseFilter)?.department_id || ''
  const program = (courseId: string) => data?.programs.find((p) => p.id === course(courseId)?.program_id)
  const typeName = (id: string) => nameOf(data?.semester_types, id, (t) => t.name)
  const shiftName = (id: string) => nameOf(data?.time_shifts, id, (s) => s.name)

  const editor = useEditor<BlockRow, Form>('blocks', {
    noun: 'Block',
    empty: () => ({
      course_id: courseFilter,
      year_level: '',
      semester_type_id: '',
      headcount: '',
      merge_eligible: false,
      shift_mode: 'shift',
      time_shift_id: '',
      custom_start: '',
      custom_end: '',
    }),
    toForm: (r) => ({
      course_id: r.course_id,
      year_level: String(r.year_level),
      semester_type_id: r.semester_type_id,
      headcount: r.headcount === null ? '' : String(r.headcount),
      merge_eligible: r.merge_eligible,
      shift_mode: r.time_shift_id ? 'shift' : r.custom_start ? 'custom' : 'none',
      time_shift_id: r.time_shift_id ?? '',
      custom_start: r.custom_start ?? '',
      custom_end: r.custom_end ?? '',
    }),
    toBody: (f) => ({ ...f }),
    onSaved: (row) => list.setRows((rows) => upsert(rows, row)),
  })
  const action = useRecordAction<BlockRow>('blocks', { onDone: (row, updated) => list.setRows((rows) => applyAction(rows, row, updated)) })

  const deptCourses = courses.filter((c) => !department || c.department_id === department)
  const rows = list.rows
    .filter((r) => (courseFilter ? r.course_id === courseFilter : !department || course(r.course_id)?.department_id === department))
    .filter((r) => matches(query, r.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

  const formProgram = program(editor.form.course_id)
  const years = formProgram ? Array.from({ length: formProgram.max_year - formProgram.min_year + 1 }, (_, i) => formProgram.min_year + i) : []
  const activeTypes = (data?.semester_types ?? []).filter((t) => t.is_active)
  const previewCode = course(editor.form.course_id)?.code
  const previewSem = data?.semester_types.find((t) => t.id === editor.form.semester_type_id)?.code

  function selectCourse(id: string) {
    const next = new URLSearchParams(params)
    if (id) next.set('course', id)
    else next.delete('course')
    setParams(next)
  }

  return (
    <Panel
      title="Blocks"
      back={{ to: '?tab=courses', label: 'Courses' }}
      description="Sections per course, year level and semester. Set each block's headcount, merge flag and preferred shift; blocks without a headcount are skipped by generation."
      search={{ value: query, onChange: setQuery, label: 'Search blocks' }}
      onAdd={() => editor.open(null)}
      addLabel="Add block"
      actions={
        <Button variant="secondary" onClick={() => setSeveralOpen(true)}>
          Create several
        </Button>
      }
      error={list.error}
      onRetry={list.reload}
      filters={
        <>
          <SelectInput
            label="Department"
            className="w-full sm:w-64"
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value)
              selectCourse('')
            }}
            placeholder="All departments"
            options={(data?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))}
          />
          <SelectInput
            label="Course"
            className="w-full sm:w-72"
            value={courseFilter}
            onChange={(e) => selectCourse(e.target.value)}
            placeholder="All courses"
            options={deptCourses.map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
          />
        </>
      }
    >
      <DataTable
        caption="Blocks"
        columns={[
          { key: 'name', header: 'Block', render: (r) => <span className="font-semibold text-fg">{r.name}</span> },
          { key: 'year', header: 'Year', render: (r) => r.year_level, className: 'w-16' },
          { key: 'sem', header: 'Semester', render: (r) => typeName(r.semester_type_id), hideOnMobile: true },
          { key: 'head', header: 'Headcount', render: (r) => (r.headcount === null ? <span className="text-warn">Not configured</span> : r.headcount) },
          {
            key: 'shift',
            header: 'Shift',
            render: (r) => (r.time_shift_id ? shiftName(r.time_shift_id) : r.custom_start ? `${formatTime(r.custom_start)}–${formatTime(r.custom_end)}` : '—'),
            hideOnMobile: true,
          },
          { key: 'merge', header: 'Merge', render: (r) => (r.merge_eligible ? 'Yes' : '—'), hideOnMobile: true },
          { key: 'status', header: 'Status', render: (r) => <ActiveBadge active={r.is_active} /> },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        muted={(r) => !r.is_active}
        empty={courseFilter ? 'This course has no blocks yet.' : 'No blocks match.'}
        actions={(r) => (
          <>
            <RowButton onClick={() => editor.open(r)} label={`Edit ${r.name}`}>
              Edit
            </RowButton>
            <RowButton tone="success" readsOnly onClick={() => void exportFile.run(r.id, r.name)} label={`Export schedule of ${r.name}`}>
              Export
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
          </>
        )}
      />

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add block' : `Edit ${editor.row?.name ?? 'block'}`}
        description={editor.isNew && previewCode && editor.form.year_level && previewSem ? `The name will be ${previewCode}${editor.form.year_level}${previewSem} + the next free letter.` : undefined}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectInput
            label="Course"
            required
            className="sm:col-span-3"
            value={editor.form.course_id}
            onChange={(e) => editor.set('course_id', e.target.value)}
            error={editor.errors.course_id}
            placeholder="Choose a course"
            disabled={!editor.isNew}
            options={courses.filter((c) => c.is_active || c.id === editor.form.course_id).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
          />
          <SelectInput
            label="Year level"
            required
            value={editor.form.year_level}
            onChange={(e) => editor.set('year_level', e.target.value)}
            error={editor.errors.year_level}
            placeholder="Choose"
            disabled={!editor.isNew}
            options={(editor.isNew ? years : [Number(editor.form.year_level)]).map((y) => ({ value: String(y), label: String(y) }))}
          />
          <SelectInput
            label="Semester"
            required
            className="sm:col-span-2"
            value={editor.form.semester_type_id}
            onChange={(e) => editor.set('semester_type_id', e.target.value)}
            error={editor.errors.semester_type_id}
            placeholder="Choose"
            disabled={!editor.isNew}
            options={(editor.isNew ? activeTypes : (data?.semester_types ?? [])).map((t) => ({ value: t.id, label: t.name }))}
          />
        </div>
        {!editor.isNew && <p className="text-xs text-muted">Name, year level and semester cannot change. Add a new block and deactivate this one instead.</p>}
        <TextInput
          label="Headcount"
          type="number"
          min={1}
          value={editor.form.headcount}
          onChange={(e) => editor.set('headcount', e.target.value)}
          error={editor.errors.headcount}
          hint="Leave empty while the section is not configured yet."
        />
        <SegmentedChoice<ShiftMode>
          legend="Preferred time"
          value={editor.form.shift_mode}
          onChange={(v) => editor.set('shift_mode', v)}
          options={[
            { value: 'shift', label: 'Time shift' },
            { value: 'custom', label: 'Custom times' },
            { value: 'none', label: 'Not set' },
          ]}
        />
        {editor.form.shift_mode === 'shift' && (
          <SelectInput
            label="Time shift"
            required
            value={editor.form.time_shift_id}
            onChange={(e) => editor.set('time_shift_id', e.target.value)}
            error={editor.errors.time_shift_id}
            placeholder="Choose a shift"
            options={(data?.time_shifts ?? []).map((s) => ({ value: s.id, label: `${s.name} (${formatTime(s.start_time)}–${formatTime(s.end_time)})` }))}
          />
        )}
        {editor.form.shift_mode === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Start" type="time" required value={editor.form.custom_start} onChange={(e) => editor.set('custom_start', e.target.value)} error={editor.errors.custom_start} />
            <TextInput label="End" type="time" required value={editor.form.custom_end} onChange={(e) => editor.set('custom_end', e.target.value)} error={editor.errors.custom_end} />
          </div>
        )}
        <Checkbox
          label="Merge-eligible"
          description="Can share a class with blocks of other courses taking the same subject, year level and semester."
          checked={editor.form.merge_eligible}
          onChange={(e) => editor.set('merge_eligible', e.target.checked)}
        />
      </FormModal>

      <CreateSeveralModal
        open={severalOpen}
        defaultCourse={courseFilter}
        onClose={() => setSeveralOpen(false)}
        onCreated={(created) => {
          list.setRows((rows) => [...rows, ...created])
          toast.success(`${created.length} blocks created: ${created.map((b) => b.name).join(', ')}. Set each one's headcount with Edit.`)
        }}
      />
      {action.dialog}
      {exportFile.dialog}
    </Panel>
  )
}

/** "Create several blocks" (flowchart 12, connector M): names from the next free letters, A–ZZ. */
function CreateSeveralModal({
  open,
  defaultCourse,
  onClose,
  onCreated,
}: {
  open: boolean
  defaultCourse: string
  onClose: () => void
  onCreated: (rows: BlockRow[]) => void
}) {
  const { data } = useLookups()
  const [form, setForm] = useState({ course_id: defaultCourse, year_level: '', semester_type_id: '', count: '2' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))
  const program = data?.programs.find((p) => p.id === data.courses.find((c) => c.id === form.course_id)?.program_id)
  const years = program ? Array.from({ length: program.max_year - program.min_year + 1 }, (_, i) => program.min_year + i) : []

  async function submit() {
    setPending(true)
    setErrors({})
    setFormError(null)
    try {
      onCreated(await configApi.createSeveralBlocks(form))
      onClose()
    } catch (error) {
      if (error instanceof ApiError && error.field) setErrors({ [error.field]: error.message })
      else setFormError(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <FormModal
      open={open}
      title="Create several blocks"
      description="New blocks have no headcount, merge flag or shift until you edit each one."
      onClose={onClose}
      onSubmit={submit}
      pending={pending}
      error={formError}
      submitLabel="Create blocks"
    >
      <SelectInput
        label="Course"
        required
        value={form.course_id}
        onChange={(e) => set('course_id', e.target.value)}
        error={errors.course_id}
        placeholder="Choose a course"
        options={(data?.courses ?? []).filter((c) => c.is_active).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
      />
      <div className="grid grid-cols-3 gap-3">
        <SelectInput label="Year level" required value={form.year_level} onChange={(e) => set('year_level', e.target.value)} error={errors.year_level} placeholder="Choose" options={years.map((y) => ({ value: String(y), label: String(y) }))} />
        <SelectInput
          label="Semester"
          required
          value={form.semester_type_id}
          onChange={(e) => set('semester_type_id', e.target.value)}
          error={errors.semester_type_id}
          placeholder="Choose"
          options={(data?.semester_types ?? []).filter((t) => t.is_active).map((t) => ({ value: t.id, label: t.name }))}
        />
        <TextInput label="How many" type="number" min={1} max={50} required value={form.count} onChange={(e) => set('count', e.target.value)} error={errors.count} />
      </div>
    </FormModal>
  )
}
