import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { groupBlocksByCourse, scheduleFileName, scheduleSheet, type ScheduleCsvKind } from '@/entities/schedule'
import { WeekGrid } from '@/widgets/master-schedule'
import type { ScheduleSlot, Term } from '@/shared/api'
import { downloadTable, errorMessage, formatLabel } from '@/shared/lib'
import {
  AlertTriangleIcon,
  Badge,
  Button,
  Section,
  SectionHeader,
  CheckIcon,
  DataTable,
  DownloadIcon,
  EyeIcon,
  SegmentedChoice,
  SelectInput,
  useFormatChoice,
  type Column,
} from '@/shared/ui'

type Scope = ScheduleCsvKind

const SCOPES: { value: Scope; label: string }[] = [
  { value: 'master', label: 'Master Schedule' },
  { value: 'room', label: 'Room' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'block', label: 'Block' },
]

const ENTITY: Record<Exclude<Scope, 'master'>, { label: string; of: (s: ScheduleSlot) => [string | null, string | null]; detail: (s: ScheduleSlot) => string }> = {
  room: { label: 'Room', of: (s) => [s.roomId, s.roomName], detail: (s) => `${[s.blockName, ...s.mergedWith].join(' + ')} · ${s.facultyName ?? 'Unassigned'}` },
  teacher: { label: 'Teacher', of: (s) => [s.facultyId, s.facultyName], detail: (s) => `${[s.blockName, ...s.mergedWith].join(' + ')} · ${s.roomName ?? 'No room'}` },
  block: { label: 'Course / Year-Level Block', of: (s) => [s.blockId, s.blockName], detail: (s) => `${s.roomName ?? 'No room'} · ${s.facultyName ?? 'Unassigned'}` },
}

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const MASTER_COLUMNS: Column<ScheduleSlot>[] = [
  { key: 'room', header: 'Room', render: (s) => <span className="font-semibold text-fg">{s.roomName ?? '—'}</span> },
  { key: 'day', header: 'Day', render: (s) => s.day },
  { key: 'time', header: 'Time', render: (s) => <span className="whitespace-nowrap tabular-nums">{`${s.start}–${s.end}`}</span> },
  {
    key: 'subject',
    header: 'Subject',
    render: (s) => (
      <span>
        {s.subjectCode} <span className="text-muted">{s.sessionType === 'lab' ? 'Lab' : 'Lecture'}</span>
      </span>
    ),
  },
  { key: 'block', header: 'Block', render: (s) => [s.blockName, ...s.mergedWith].join(' + ') },
  { key: 'teacher', header: 'Teacher', hideOnMobile: true, render: (s) => s.facultyName ?? <Badge tone="danger">Unassigned</Badge> },
]

type Banner = { kind: 'done'; fileName: string; format: string } | { kind: 'write-error'; message: string } | { kind: 'empty' }

/**
 * Export scope, preview and CSV download (flowchart 23, 5.2 to 5.6): pick
 * the Master Schedule or one room, teacher or block; an empty selection
 * shows E5.1; the preview is read-only; a failed write shows E5.2 with a
 * retry. Closing the preview without exporting returns to the Dashboard.
 */
export function ExportCard({ slots, term }: { slots: ScheduleSlot[]; term: Term }) {
  const navigate = useNavigate()
  const [scope, setScope] = useState<Scope>('master')
  const [entityId, setEntityId] = useState('')
  const [preview, setPreview] = useState<{ scope: Scope; entityId: string } | null>(null)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [exported, setExported] = useState(false)
  const { choose, dialog } = useFormatChoice('Export schedule', 'Choose a file format.')

  const entities = useMemo(() => {
    if (scope === 'master') return []
    const map = new Map<string, string>()
    for (const s of slots) {
      const [id, name] = ENTITY[scope].of(s)
      if (id && name) map.set(id, name)
    }
    return [...map].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
  }, [slots, scope])

  const blockGroups = useMemo(() => (scope === 'block' ? groupBlocksByCourse(slots) : undefined), [slots, scope])

  const rowsFor = (sc: Scope, id: string) => (sc === 'master' ? slots : slots.filter((s) => ENTITY[sc].of(s)[0] === id))
  const nameFor = (sc: Scope, id: string) => (sc === 'master' ? '' : (entities.find((e) => e.value === id)?.label ?? ''))

  function changeScope(next: Scope) {
    setScope(next)
    setEntityId('')
    setPreview(null)
    setBanner(null)
  }

  function openPreview() {
    setBanner(null)
    if (scope !== 'master' && !entityId) return
    if (rowsFor(scope, entityId).length === 0) {
      setBanner({ kind: 'empty' })
      return
    }
    setExported(false)
    setPreview({ scope, entityId })
  }

  function exportFile() {
    if (!preview) return
    const rows = rowsFor(preview.scope, preview.entityId)
    const base = scheduleFileName(preview.scope, term, nameFor(preview.scope, preview.entityId))
    choose(async (format) => {
      try {
        const fileName = await downloadTable(base, format, scheduleSheet(preview.scope, rows))
        setExported(true)
        setBanner({ kind: 'done', fileName, format: formatLabel(format) })
      } catch (error) {
        setBanner({ kind: 'write-error', message: errorMessage(error, 'The browser refused the download.') })
      }
    })
  }

  const previewRows = preview ? rowsFor(preview.scope, preview.entityId) : []
  const masterRows = [...previewRows].sort(
    (a, b) =>
      (a.roomName ?? '').localeCompare(b.roomName ?? '', undefined, { numeric: true }) ||
      DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) ||
      a.start.localeCompare(b.start),
  )
  const previewTitle = preview
    ? preview.scope === 'master'
      ? 'Master Room-by-Room Schedule'
      : `${ENTITY[preview.scope].label}: ${nameFor(preview.scope, preview.entityId)}`
    : ''

  return (
    <div className="space-y-4 sm:space-y-6">
      <Section aria-labelledby="export-title" className="p-5 sm:p-6">
        <SectionHeader titleId="export-title" title="Export a schedule" description={`Every file is for ${term.label} only and carries its term stamp.`} />
        <div className="mt-5 flex flex-wrap items-end gap-4">
          <SegmentedChoice legend="Export scope" options={SCOPES} value={scope} onChange={changeScope} />
          {scope !== 'master' && (
            <SelectInput
              label={ENTITY[scope].label}
              className="w-full sm:w-64"
              value={entityId}
              onChange={(e) => {
                setEntityId(e.target.value)
                setPreview(null)
                setBanner(null)
              }}
              placeholder={`Select a ${scope}`}
              options={entities}
              groups={blockGroups}
            />
          )}
          <Button size="md" onClick={openPreview} disabled={scope !== 'master' && !entityId}>
            <EyeIcon width={16} height={16} aria-hidden="true" />
            Preview
          </Button>
        </div>

        <div aria-live="polite">
          {banner?.kind === 'empty' && (
            <p role="alert" className="mt-4 flex items-center gap-2 rounded-lg bg-warn-soft px-3 py-2.5 text-sm text-fg">
              <AlertTriangleIcon width={16} height={16} className="shrink-0 text-warn" aria-hidden="true" />
              No generated schedule found for this selection.
            </p>
          )}
          {banner?.kind === 'done' && (
            <p className="mt-4 flex items-center gap-2 rounded-lg bg-ok-soft px-3 py-2.5 text-sm text-fg">
              <CheckIcon width={16} height={16} className="shrink-0 text-ok" aria-hidden="true" />
              <span>
                {banner.format} export complete: <span className="font-semibold break-all">{banner.fileName}</span>
              </span>
            </p>
          )}
          {banner?.kind === 'write-error' && (
            <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-brand-red-soft px-3 py-2.5 text-sm text-fg">
              <span>
                The file could not be written. Close the file if it is open in a spreadsheet, or check the download folder, then retry. ({banner.message})
              </span>
              <Button variant="secondary" onClick={exportFile}>
                Retry
              </Button>
            </div>
          )}
        </div>
      </Section>

      {preview && (
        <Section aria-labelledby="preview-title" className="p-5 sm:p-6">
          <SectionHeader
            titleId="preview-title"
            title={previewTitle}
            description={`${term.isArchived ? 'Read-only preview of an archived term' : 'Preview'} · ${previewRows.length} class meetings`}
            action={
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => (exported ? setPreview(null) : navigate('/'))}>
                  Close
                </Button>
                <Button size="md" onClick={exportFile}>
                  <DownloadIcon width={16} height={16} aria-hidden="true" />
                  Export
                </Button>
              </div>
            }
          />
          <div className="mt-5">
            {preview.scope === 'master' ? (
              <DataTable columns={MASTER_COLUMNS} rows={masterRows} rowKey={(s) => s.id} caption={previewTitle} empty="No classes." />
            ) : (
              <WeekGrid slots={previewRows} caption={previewTitle} detail={ENTITY[preview.scope].detail} />
            )}
          </div>
        </Section>
      )}
      {dialog}
    </div>
  )
}
