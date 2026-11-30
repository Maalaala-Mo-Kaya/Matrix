import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { termsArchivedBy, TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import type { TermRow } from '@/shared/api'
import { errorMessage, useConfigList } from '@/shared/lib'
import { Badge, buttonClassName, ConfirmDialog, DataTable, FormModal, RowButton, SelectInput, TextInput, useToast } from '@/shared/ui'
import { nameOf, useLookups } from '../../model/lookupsContext'
import { upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { Panel } from '../../ui/Panel'

interface Form {
  academic_year: string
  semester_type_id: string
}

const startYear = (t: TermRow) => Number(t.academic_year.slice(0, 4))

/**
 * Flowchart 05: terms are one semester of an academic year, unique by year +
 * semester type, never deleted, and archived (read-only) when a newer term is
 * selected. A term is editable until it has a generated schedule.
 */
export function TermsView() {
  const list = useConfigList<TermRow>('terms')
  const { data, reload: reloadLookups } = useLookups()
  const terms = useWorkspaceTerm()
  const toast = useToast()
  const navigate = useNavigate()
  const [askTesda, setAskTesda] = useState<TermRow | null>(null)
  const [switchTo, setSwitchTo] = useState<{ id: string; label: string; archiving: string[] } | null>(null)
  const [switching, setSwitching] = useState(false)

  const typeName = (id: string) => nameOf(data?.semester_types, id, (t) => t.name)
  const typeOrder = (id: string) => data?.semester_types.find((t) => t.id === id)?.sort_order ?? 0
  const sorted = [...list.rows].sort((a, b) => startYear(b) - startYear(a) || typeOrder(b.semester_type_id) - typeOrder(a.semester_type_id))
  const label = (t: TermRow) => `AY ${t.academic_year} · ${typeName(t.semester_type_id)}`

  const editor = useEditor<TermRow, Form>('terms', {
    noun: 'Term',
    empty: () => {
      const year = new Date().getFullYear()
      return { academic_year: `${year}-${year + 1}`, semester_type_id: '' }
    },
    toForm: (r) => ({ academic_year: r.academic_year, semester_type_id: r.semester_type_id }),
    toBody: (f) => ({ ...f }),
    onSaved: (row, isNew) => {
      list.setRows((rows) => upsert(rows, row))
      void terms.reload()
      reloadLookups()
      if (isNew) setAskTesda(row)
    },
  })

  function requestSwitch(row: TermRow) {
    const entry = terms.terms.find((t) => t.id === row.id)
    if (!entry) return
    setSwitchTo({ id: row.id, label: entry.label, archiving: termsArchivedBy(entry, terms.terms, terms.workspace).map((t) => t.label) })
  }

  async function confirmSwitch() {
    if (!switchTo) return
    setSwitching(true)
    try {
      const archived = await terms.select(switchTo.id)
      list.reload()
      toast.success(archived > 0 ? `Workspace term set. ${archived} older term${archived === 1 ? '' : 's'} archived.` : 'Workspace term set.')
      setSwitchTo(null)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSwitching(false)
    }
  }

  const activeTypes = (data?.semester_types ?? []).filter((t) => t.is_active || t.id === editor.form.semester_type_id)

  return (
    <Panel
      title="Semester / Terms"
      description="Each term is one semester of an academic year and starts as a blank schedule on the shared master data. Selecting a newer term archives the older ones."
      onAdd={() => editor.open(null)}
      addLabel="Add term"
      actions={
        <>
          <Link to="?tab=terms&view=semester-types" className={`${buttonClassName('ghost')} h-10!`}>
            Semester types
          </Link>
          <Link to="?tab=terms&view=tesda" className={`${buttonClassName('ghost')} h-10!`}>
            TESDA batches
          </Link>
        </>
      }
      error={list.error}
      onRetry={list.reload}
    >
      <DataTable
        caption="Academic terms"
        columns={[
          { key: 'year', header: 'Academic year', render: (r) => <span className="font-medium text-fg">AY {r.academic_year}</span> },
          { key: 'sem', header: 'Semester', render: (r) => typeName(r.semester_type_id) },
          {
            key: 'status',
            header: 'Status',
            render: (r) => {
              const entry = terms.terms.find((t) => t.id === r.id)
              return (
                <span className="inline-flex flex-wrap gap-1.5">
                  {entry && <TermStatusBadge term={entry} />}
                  {terms.workspace?.id === r.id && <Badge tone="accent">Workspace</Badge>}
                </span>
              )
            },
          },
        ]}
        rows={sorted}
        rowKey={(r) => r.id}
        loading={list.loading}
        muted={(r) => r.is_archived}
        empty="No terms yet. Add the first academic term."
        actions={(r) => (
          <>
            {terms.workspace?.id !== r.id && (
              <RowButton tone="muted" onClick={() => requestSwitch(r)} label={`Use ${label(r)} as the workspace term`}>
                {r.is_archived ? 'Open read-only' : 'Use as workspace'}
              </RowButton>
            )}
            <RowButton onClick={() => editor.open(r)} disabled={r.is_archived} label={`Edit ${label(r)}`}>
              Edit
            </RowButton>
          </>
        )}
      />

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add term' : 'Edit term'}
        description={editor.isNew ? 'A new term starts with a blank schedule.' : undefined}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
        size="sm"
      >
        <TextInput
          label="Academic year"
          required
          autoFocus
          value={editor.form.academic_year}
          onChange={(e) => editor.set('academic_year', e.target.value)}
          error={editor.errors.academic_year}
          placeholder="2025-2026"
          hint="Two consecutive years, for example 2025-2026."
        />
        <SelectInput
          label="Semester type"
          required
          value={editor.form.semester_type_id}
          onChange={(e) => editor.set('semester_type_id', e.target.value)}
          error={editor.errors.semester_type_id}
          placeholder="Choose a semester type"
          options={activeTypes.map((t) => ({ value: t.id, label: t.name }))}
          hint={
            <>
              Set the list in{' '}
              <Link to="?tab=terms&view=semester-types" onClick={editor.close} className="text-accent underline">
                Semester types
              </Link>
              .
            </>
          }
        />
      </FormModal>

      <ConfirmDialog
        open={askTesda !== null}
        title="Add TESDA batch dates now?"
        confirmLabel="Open TESDA batches"
        cancelLabel="Not now"
        onCancel={() => setAskTesda(null)}
        onConfirm={() => {
          const id = askTesda?.id
          setAskTesda(null)
          navigate(`?tab=terms&view=tesda&term=${id ?? ''}`)
        }}
      >
        TESDA is optional per term. You can add batches now, leave their dates pending, or come back later.
      </ConfirmDialog>

      <ConfirmDialog
        open={switchTo !== null}
        title={`Use ${switchTo?.label ?? ''} as the workspace term?`}
        confirmLabel={switchTo && switchTo.archiving.length > 0 ? 'Switch and archive' : 'Switch'}
        pending={switching}
        onCancel={() => setSwitchTo(null)}
        onConfirm={() => void confirmSwitch()}
      >
        {switchTo && switchTo.archiving.length > 0 ? (
          <>
            <p>This is a newer term, so these older terms become archived and read-only:</p>
            <ul className="mt-2 list-disc pl-5 text-fg">
              {switchTo.archiving.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>Every page will work on this term. An archived term opens read-only.</p>
        )}
      </ConfirmDialog>
    </Panel>
  )
}
