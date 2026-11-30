import { useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useWorkspaceTerm } from '@/entities/term'
import { configApi, type PlacementSummary, type TesdaBatchRow } from '@/shared/api'
import { useConfigList } from '@/shared/lib'
import { Badge, DataTable, FormModal, RowButton, SelectInput, TextInput, useToast } from '@/shared/ui'
import { nameOf, useLookups } from '../../model/lookupsContext'
import { applyAction, formatDate, upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { useRecordAction } from '../../model/useRecordAction'
import { Panel } from '../../ui/Panel'

interface Form {
  course_id: string
  year_level: string
  start_date: string
  end_date: string
}

/**
 * Flowchart 07: one batch per TESDA course and year level per term. Dates can
 * stay pending (a pending batch holds no rooms). Saving runs TESDA Placement
 * for that batch (flowchart 21) and reports what it did.
 */
export function TesdaBatchesView() {
  const list = useConfigList<TesdaBatchRow>('tesda-batches')
  const { data } = useLookups()
  const { terms, workspace } = useWorkspaceTerm()
  const toast = useToast()
  const navigate = useNavigate()
  const placement = useRef<PlacementSummary | null>(null)
  const [params, setParams] = useSearchParams()
  const termId = params.get('term') || workspace?.id || ''
  const term = terms.find((t) => t.id === termId) ?? null
  const readOnly = term?.isArchived ?? false

  const tesdaProgram = data?.programs.find((p) => p.name === 'TESDA')
  const tesdaCourses = (data?.courses ?? []).filter((c) => c.program_id === tesdaProgram?.id && c.is_active)

  const editor = useEditor<TesdaBatchRow, Form>('tesda-batches', {
    noun: 'TESDA batch',
    empty: () => ({ course_id: '', year_level: '', start_date: '', end_date: '' }),
    toForm: (r) => ({ course_id: r.course_id, year_level: String(r.year_level), start_date: r.start_date ?? '', end_date: r.end_date ?? '' }),
    toBody: (f) => ({ ...f, term_id: termId }),
    save: async (form, row) => {
      const saved = await configApi.saveTesdaBatch(row?.id ?? null, { ...form, term_id: termId })
      placement.current = saved.placement
      return saved.row
    },
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reportPlacement(placement.current)
    },
  })
  const action = useRecordAction<TesdaBatchRow>('tesda-batches', {
    onDone: (row, updated) => list.setRows((rows) => applyAction(rows, row, updated)),
  })

  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

  function reportPlacement(p: PlacementSummary | null) {
    if (!p) return
    if (p.status === 'released') {
      if (p.clearedSlots > 0) toast.info(`Dates are pending, so the batch released ${count(p.clearedSlots, 'slot')} to regular classes.`)
    } else if (p.status === 'waiting') {
      toast.info('This term has no schedule yet. Generate Schedule will place the batch.')
    } else if (p.status === 'placed') {
      const moved = p.movedSlots > 0 ? `, ${count(p.movedSlots, 'borrowed slot')} moved to standby rooms` : ''
      if (p.problems > 0) {
        toast.info(`TESDA batch placed: ${count(p.placedClasses, 'class', 'classes')}${moved}. ${count(p.problems, 'problem')} logged; opening Problem Reports.`)
        navigate('/problems')
      } else {
        toast.success(`TESDA batch placed with no conflicts: ${count(p.placedClasses, 'class', 'classes')}${moved}.`)
      }
    }
  }

  const courseName = (id: string) => nameOf(data?.courses, id, (c) => `${c.code} · ${c.name}`)
  const rows = list.rows.filter((r) => r.term_id === termId)
  const yearOptions = tesdaProgram
    ? Array.from({ length: tesdaProgram.max_year - tesdaProgram.min_year + 1 }, (_, i) => String(tesdaProgram.min_year + i))
    : []

  return (
    <Panel
      title="TESDA Batches"
      back={{ to: '?tab=terms', label: 'Semester / Terms' }}
      description="TESDA dates per course and year level for one term. Leave both dates blank while they are pending; regular classes may borrow TESDA rooms until then."
      onAdd={() => editor.open(null)}
      addLabel="Add batch"
      readOnly={readOnly}
      error={list.error}
      onRetry={list.reload}
      filters={
        <SelectInput
          label="Term"
          className="w-full sm:w-80"
          value={termId}
          onChange={(e) => setParams({ tab: 'terms', view: 'tesda', term: e.target.value })}
          options={terms.map((t) => ({ value: t.id, label: `${t.label}${t.isArchived ? ' (archived)' : ''}` }))}
        />
      }
    >
      <DataTable
        caption="TESDA batches"
        columns={[
          { key: 'course', header: 'Course', render: (r) => <span className="font-medium text-fg">{courseName(r.course_id)}</span> },
          { key: 'year', header: 'Year level', render: (r) => r.year_level },
          {
            key: 'dates',
            header: 'Dates',
            render: (r) => (r.start_date ? `${formatDate(r.start_date)} – ${formatDate(r.end_date)}` : <Badge tone="warn">Dates pending</Badge>),
          },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty="No TESDA batches for this term. A course and year level with no batch is not offered this term."
        actions={(r) =>
          readOnly ? null : (
            <>
              <RowButton onClick={() => editor.open(r)} label={`Edit batch ${courseName(r.course_id)} year ${r.year_level}`}>
                Edit dates
              </RowButton>
              <RowButton tone="danger" onClick={() => void action.request('delete', r, `the ${courseName(r.course_id)} year ${r.year_level} batch`)}>
                Delete
              </RowButton>
            </>
          )
        }
      />

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add TESDA batch' : 'Edit batch dates'}
        description={term?.label}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError ?? editor.errors.term_id ?? null}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectInput
            label="TESDA course"
            required
            value={editor.form.course_id}
            onChange={(e) => editor.set('course_id', e.target.value)}
            error={editor.errors.course_id}
            placeholder="Choose a course"
            disabled={!editor.isNew}
            options={tesdaCourses.map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
          />
          <SelectInput
            label="Year level"
            required
            value={editor.form.year_level}
            onChange={(e) => editor.set('year_level', e.target.value)}
            error={editor.errors.year_level}
            placeholder="Choose"
            disabled={!editor.isNew}
            options={yearOptions.map((y) => ({ value: y, label: `Year ${y}` }))}
          />
          <TextInput label="Start date" type="date" value={editor.form.start_date} onChange={(e) => editor.set('start_date', e.target.value)} error={editor.errors.start_date} />
          <TextInput label="End date" type="date" value={editor.form.end_date} onChange={(e) => editor.set('end_date', e.target.value)} error={editor.errors.end_date} />
        </div>
        <p className="text-xs text-muted">
          {editor.isNew
            ? 'Course and year level cannot change later: delete the batch and add a new one.'
            : 'Clearing both dates releases the batch’s TESDA slots.'}{' '}
          The batch covers every block of this course and year level in the term’s semester.
        </p>
      </FormModal>
      {action.dialog}
    </Panel>
  )
}
