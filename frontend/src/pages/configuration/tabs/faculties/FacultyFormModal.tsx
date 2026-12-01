import { useState } from 'react'
import { DAY_LIST, type Day, type FacultyRow, type TimeWindow } from '@/shared/api'
import type { FacultyForm } from './facultyForm'
import { Button, Checkbox, CheckboxGroup, FormModal, INPUT_CLASS, SearchInput, SelectInput, TextInput, XIcon } from '@/shared/ui'
import { useLookups } from '../../model/lookupsContext'
import type { useEditor } from '../../model/useEditor'

/** Teacher profile (flowchart 15): department, employment type, levels taught, skills and preferred windows. */
export function FacultyFormModal({ editor }: { editor: ReturnType<typeof useEditor<FacultyRow, FacultyForm>> }) {
  const { data } = useLookups()
  const [subjectQuery, setSubjectQuery] = useState('')
  const { form, set, errors } = editor
  const employment = data?.employment_types.find((e) => e.id === form.employment_type_id)
  const subjects = (data?.subjects ?? []).filter((s) => s.is_active || form.subject_ids.includes(s.id))
  const shown = subjects.filter((s) => !subjectQuery || `${s.code} ${s.title}`.toLowerCase().includes(subjectQuery.toLowerCase()))
  const incomplete = !form.department_id || !form.employment_type_id

  const setWindow = (i: number, patch: Partial<TimeWindow>) => set('time_windows', form.time_windows.map((w, j) => (j === i ? { ...w, ...patch } : w)))

  return (
    <FormModal
      open={editor.isOpen}
      title={editor.isNew ? 'Add teacher' : `Edit ${editor.row?.name ?? 'teacher'}`}
      onClose={editor.close}
      onSubmit={editor.submit}
      pending={editor.pending}
      error={editor.formError}
      size="lg"
    >
      <TextInput label="Full name" required autoFocus value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} placeholder="Maria Santos" />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectInput
          label="Department"
          value={form.department_id}
          onChange={(e) => set('department_id', e.target.value)}
          error={errors.department_id}
          placeholder="Choose a department"
          options={(data?.departments ?? []).filter((d) => d.is_active || d.id === form.department_id).map((d) => ({ value: d.id, label: d.name }))}
        />
        <SelectInput
          label="Employment type"
          value={form.employment_type_id}
          onChange={(e) => set('employment_type_id', e.target.value)}
          error={errors.employment_type_id}
          placeholder="Choose an employment type"
          options={(data?.employment_types ?? []).map((t) => ({ value: t.id, label: t.name }))}
          hint={employment ? `Teaching load: ${employment.min_units}–${employment.max_units} units (enforced by generation).` : undefined}
        />
      </div>
      {incomplete && (
        <p className="rounded-lg bg-warn-soft px-4 py-2 text-sm text-warn">Without a department and an employment type the teacher is saved as Incomplete and skipped by schedule generation.</p>
      )}

      <div className="border-t border-line pt-4">
        <Checkbox label="Teaches all levels" description="SHS, College and TESDA." checked={form.all_levels} onChange={(e) => set('all_levels', e.target.checked)} />
        {!form.all_levels && (
          <div className="mt-3">
            <CheckboxGroup
              legend="Levels taught"
              columns={3}
              options={(data?.programs ?? []).map((p) => ({ value: p.id, label: p.name }))}
              value={form.levels_taught}
              onChange={(v) => set('levels_taught', v)}
              error={errors.levels_taught}
            />
          </div>
        )}
      </div>

      <div className="border-t border-line pt-4">
        <Checkbox
          label="Can teach all subjects"
          description="Otherwise pick the subjects this teacher can teach. The ranked list per subject is set on Subjects & Units."
          checked={form.can_teach_all}
          onChange={(e) => set('can_teach_all', e.target.checked)}
        />
        {!form.can_teach_all && (
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-fg">
                Subjects <span className="font-normal text-muted">({form.subject_ids.length} selected)</span>
              </p>
              <SearchInput value={subjectQuery} onChange={setSubjectQuery} label="Find a subject" />
            </div>
            <div className="max-h-52 overflow-y-auto rounded-lg border border-line p-2">
              {shown.length === 0 ? (
                <p className="p-3 text-center text-sm text-muted">No subject matches.</p>
              ) : (
                <div className="grid gap-1 sm:grid-cols-2">
                  {shown.map((s) => (
                    <Checkbox
                      key={s.id}
                      className="rounded-lg px-2 py-1.5 hover:bg-surface-2"
                      label={s.code}
                      description={s.title}
                      checked={form.subject_ids.includes(s.id)}
                      onChange={(e) => set('subject_ids', e.target.checked ? [...form.subject_ids, s.id] : form.subject_ids.filter((x) => x !== s.id))}
                    />
                  ))}
                </div>
              )}
            </div>
            {errors.subject_ids && <p className="text-xs font-medium text-danger">{errors.subject_ids}</p>}
          </div>
        )}
      </div>

      <fieldset className="min-w-0 border-0 border-t border-line p-0 pt-4">
        <legend className="mb-2 p-0 text-sm font-semibold text-fg">Preferred time windows (optional)</legend>
        <p className="mb-3 text-xs text-muted">A preference, not a block: generation tries these hours first. Windows on the same day cannot overlap.</p>
        <div className="space-y-2">
          {form.time_windows.map((w, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-2">
              <select aria-label={`Window ${i + 1} day`} className={INPUT_CLASS} value={w.day} onChange={(e) => setWindow(i, { day: e.target.value as Day })}>
                {DAY_LIST.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input aria-label={`Window ${i + 1} start`} type="time" className={INPUT_CLASS} value={w.start} onChange={(e) => setWindow(i, { start: e.target.value })} />
              <input aria-label={`Window ${i + 1} end`} type="time" className={INPUT_CLASS} value={w.end} onChange={(e) => setWindow(i, { end: e.target.value })} />
              <button
                type="button"
                onClick={() => set('time_windows', form.time_windows.filter((_, j) => j !== i))}
                aria-label={`Remove window ${i + 1}`}
                className="rounded-lg p-2 text-muted hover:bg-brand-red-soft hover:text-danger"
              >
                <XIcon width={16} height={16} />
              </button>
            </div>
          ))}
        </div>
        <Button variant="secondary" className="mt-3" onClick={() => set('time_windows', [...form.time_windows, { day: 'Mon', start: '08:00', end: '12:00' }])}>
          Add window
        </Button>
        {errors.time_windows && (
          <p role="alert" className="mt-2 text-xs font-medium text-danger">
            {errors.time_windows}
          </p>
        )}
      </fieldset>
    </FormModal>
  )
}
