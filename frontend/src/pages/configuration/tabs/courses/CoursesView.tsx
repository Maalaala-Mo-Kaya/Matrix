import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { BlockRow, CourseRow } from '@/shared/api'
import { configApi, ApiError } from '@/shared/api'
import { errorMessage, matches, useConfigList } from '@/shared/lib'
import {
  Button,
  buttonClassName,
  DataTable,
  FormModal,
  RowButton,
  SegmentedChoice,
  SelectInput,
  TextInput,
  TreeFlow,
  useToast,
  type TreeFlowEdge,
  type TreeFlowNode,
} from '@/shared/ui'
import { nameOf, useLookups } from '../../model/lookupsContext'
import { applyAction, upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { useRecordAction } from '../../model/useRecordAction'
import { ActiveBadge, Panel } from '../../ui/Panel'

interface Form {
  department_id: string
  code: string
  name: string
  program_id: string
}

/**
 * Flowchart 11: pick the department, then manage its courses. Course codes are
 * unique (block names use them); department, code and program are fixed once added;
 * courses are deactivated, never deleted.
 */
export function CoursesView() {
  const navigate = useNavigate()
  const list = useConfigList<CourseRow>('courses')
  const blocks = useConfigList<BlockRow>('blocks')
  const { data, reload } = useLookups()
  const [department, setDepartment] = useState('')
  const [query, setQuery] = useState('')
  const [viewMode, setViewMode] = useState<'table' | 'tree'>('table')
  const [yearsOpen, setYearsOpen] = useState(false)

  const editor = useEditor<CourseRow, Form>('courses', {
    noun: 'Course',
    empty: () => ({ department_id: department, code: '', name: '', program_id: '' }),
    toForm: (r) => ({ department_id: r.department_id, code: r.code, name: r.name, program_id: r.program_id }),
    toBody: (f) => ({ ...f }),
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const action = useRecordAction<CourseRow>('courses', {
    confirmName: true,
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  const departments = useMemo(() => data?.departments ?? [], [data?.departments])
  const programName = (id: string) => nameOf(data?.programs, id, (p) => p.name)
  const rows = useMemo(
    () => list.rows.filter((r) => (!department || r.department_id === department) && matches(query, r.code, r.name)),
    [list.rows, department, query],
  )

  const { treeNodes, treeEdges } = useMemo(() => {
    const nodes: TreeFlowNode[] = []
    const edges: TreeFlowEdge[] = []
    if (viewMode !== 'tree') return { treeNodes: nodes, treeEdges: edges }

    const visibleDepts = departments.filter((d) => (!department || d.id === department) && rows.some((r) => r.department_id === d.id))
    let yCursor = 0
    const ROW_H = 88

    for (const dept of visibleDepts) {
      const deptCourses = rows.filter((r) => r.department_id === dept.id)
      const deptStartY = yCursor
      for (const course of deptCourses) {
        const courseBlocks = blocks.rows.filter((b) => b.course_id === course.id)
        const courseStartY = yCursor
        if (courseBlocks.length === 0) {
          yCursor += ROW_H
        } else {
          for (const block of courseBlocks) {
            nodes.push({
              id: `block:${block.id}`,
              type: 'treeNode',
              position: { x: 560, y: yCursor },
              data: {
                label: block.name,
                subtitle: `Year ${block.year_level}${block.headcount ? ` · ${block.headcount} students` : ''}`,
                tone: block.is_active ? 'neutral' : 'muted',
              },
            })
            edges.push({ id: `e-${course.id}-${block.id}`, source: `course:${course.id}`, target: `block:${block.id}` })
            yCursor += ROW_H
          }
        }
        const courseY = courseStartY + Math.max(0, (yCursor - courseStartY - ROW_H) / 2)
        nodes.push({
          id: `course:${course.id}`,
          type: 'treeNode',
          position: { x: 280, y: courseY },
          data: {
            label: course.code,
            subtitle: course.name,
            badge: `${courseBlocks.length} blk`,
            tone: course.is_active ? 'accent' : 'muted',
          },
        })
        edges.push({ id: `e-${dept.id}-${course.id}`, source: `dept:${dept.id}`, target: `course:${course.id}` })
      }
      const deptY = deptStartY + Math.max(0, (yCursor - deptStartY - ROW_H) / 2)
      nodes.push({
        id: `dept:${dept.id}`,
        type: 'treeNode',
        position: { x: 0, y: deptY },
        data: {
          label: dept.name,
          badge: `${deptCourses.length} crs`,
          tone: dept.is_active ? 'neutral' : 'muted',
        },
      })
    }
    return { treeNodes: nodes, treeEdges: edges }
  }, [viewMode, departments, department, rows, blocks.rows])

  return (
    <Panel
      title="Courses"
      description="Courses belong to a department and a program (SHS, College or TESDA). Their blocks are managed under each course."
      search={{ value: query, onChange: setQuery, label: 'Search courses' }}
      onAdd={() => editor.open(null)}
      addLabel="Add course"
      actions={
        <>
          <SegmentedChoice
            legend="View"
            hideLegend
            options={[
              { value: 'table', label: 'Table' },
              { value: 'tree', label: 'Tree' },
            ]}
            value={viewMode}
            onChange={setViewMode}
          />
          <Link to="?tab=courses&view=blocks" className={buttonClassName('secondary')}>
            All blocks
          </Link>
          <Button variant="secondary" onClick={() => setYearsOpen(true)}>
            Program year levels
          </Button>
        </>
      }
      error={list.error}
      onRetry={list.reload}
      filters={
        <SelectInput
          label="Department"
          className="w-full sm:w-80"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          placeholder="All departments"
          options={departments.map((d) => ({ value: d.id, label: d.is_active ? d.name : `${d.name} (inactive)` }))}
        />
      }
    >
      {viewMode === 'tree' ? (
        <TreeFlow
          nodes={treeNodes}
          edges={treeEdges}
          empty={department || query ? 'No course matches.' : 'No courses yet. Add the first one.'}
          onSelectNode={(id) => {
            if (id.startsWith('course:')) {
              const row = rows.find((r) => r.id === id.slice(7))
              if (row) editor.open(row)
            } else if (id.startsWith('block:')) {
              const blk = blocks.rows.find((b) => b.id === id.slice(6))
              if (blk) navigate(`?tab=courses&view=blocks&course=${blk.course_id}`)
            }
          }}
        />
      ) : (
        <DataTable
        caption="Courses"
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-semibold text-fg">{r.code}</span>, className: 'w-24' },
          { key: 'name', header: 'Course', render: (r) => r.name },
          { key: 'program', header: 'Program', render: (r) => programName(r.program_id) },
          { key: 'dept', header: 'Department', render: (r) => nameOf(departments, r.department_id, (d) => d.name), hideOnMobile: true },
          { key: 'blocks', header: 'Blocks', render: (r) => blocks.rows.filter((b) => b.course_id === r.id).length },
          { key: 'status', header: 'Status', render: (r) => <ActiveBadge active={r.is_active} /> },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        muted={(r) => !r.is_active}
        empty={department || query ? 'No course matches.' : 'No courses yet. Add the first one.'}
        actions={(r) => (
          <>
            <Link to={`?tab=courses&view=blocks&course=${r.id}`} className="relative inline-flex h-8 items-center rounded-lg px-2.5 text-xs after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']  font-semibold text-accent hover:bg-accent-soft">
              Blocks
            </Link>
            <RowButton onClick={() => editor.open(r)} label={`Edit ${r.code}`}>
              Edit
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
      )}

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add course' : `Edit ${editor.row?.code ?? 'course'}`}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
      >
        <SelectInput
          label="Department"
          required
          value={editor.form.department_id}
          onChange={(e) => editor.set('department_id', e.target.value)}
          error={editor.errors.department_id}
          placeholder="Choose a department"
          disabled={!editor.isNew}
          options={departments.filter((d) => d.is_active || d.id === editor.form.department_id).map((d) => ({ value: d.id, label: d.name }))}
        />
        <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          <TextInput
            label="Code"
            required
            maxLength={10}
            value={editor.form.code}
            onChange={(e) => editor.set('code', e.target.value.toUpperCase())}
            error={editor.errors.code}
            disabled={!editor.isNew}
            placeholder="BSIT"
          />
          <TextInput label="Course name" required autoFocus value={editor.form.name} onChange={(e) => editor.set('name', e.target.value)} error={editor.errors.name} placeholder="BS Information Technology" />
        </div>
        <SelectInput
          label="Program"
          required
          value={editor.form.program_id}
          onChange={(e) => editor.set('program_id', e.target.value)}
          error={editor.errors.program_id}
          placeholder="Choose a program"
          disabled={!editor.isNew}
          options={(data?.programs ?? []).map((p) => ({ value: p.id, label: `${p.name} (years ${p.min_year}–${p.max_year})` }))}
          hint={editor.isNew ? 'The department, code and program are fixed once added. To change them, add a new course.' : 'The department, code and program cannot change.'}
        />
      </FormModal>
      <ProgramYearsModal open={yearsOpen} onClose={() => setYearsOpen(false)} onSaved={reload} />
      {action.dialog}
    </Panel>
  )
}

/** "Set program year levels" (flowchart 11, connector Y). */
function ProgramYearsModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { data } = useLookups()
  const toast = useToast()
  const [values, setValues] = useState<Record<string, { min: string; max: string }>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)
  const programs = data?.programs ?? []
  const value = (id: string, key: 'min' | 'max', fallback: number) => values[id]?.[key] ?? String(fallback)

  async function save() {
    setPending(true)
    setErrors({})
    let failed = false
    for (const p of programs) {
      const min = value(p.id, 'min', p.min_year)
      const max = value(p.id, 'max', p.max_year)
      if (min === String(p.min_year) && max === String(p.max_year)) continue
      try {
        await configApi.updateProgram(p.id, { min_year: min, max_year: max })
      } catch (error) {
        failed = true
        setErrors((e) => ({ ...e, [p.id]: error instanceof ApiError ? error.message : errorMessage(error) }))
      }
    }
    setPending(false)
    onSaved()
    if (!failed) {
      toast.success('Program year levels saved.')
      setValues({})
      onClose()
    }
  }

  return (
    <FormModal open={open} title="Program year levels" description="Used to check year levels on blocks, TESDA batches and bulk upload." onClose={onClose} onSubmit={save} pending={pending}>
      {programs.map((p) => (
        <fieldset key={p.id} className="min-w-0 border-0 border-b border-line p-0 pb-4">
          <legend className="mb-2 p-0 text-sm font-semibold text-fg">{p.name}</legend>
          <div className="grid grid-cols-2 gap-3">
            <TextInput
              label="Lowest year"
              type="number"
              min={1}
              value={value(p.id, 'min', p.min_year)}
              onChange={(e) => setValues((v) => ({ ...v, [p.id]: { min: e.target.value, max: value(p.id, 'max', p.max_year) } }))}
            />
            <TextInput
              label="Highest year"
              type="number"
              min={1}
              value={value(p.id, 'max', p.max_year)}
              onChange={(e) => setValues((v) => ({ ...v, [p.id]: { min: value(p.id, 'min', p.min_year), max: e.target.value } }))}
            />
          </div>
          {errors[p.id] && (
            <p role="alert" className="mt-2 text-xs font-medium text-danger">
              {errors[p.id]}
            </p>
          )}
        </fieldset>
      ))}
      <p className="text-xs text-muted">A range cannot shrink past a year level that a block or batch already uses.</p>
    </FormModal>
  )
}
