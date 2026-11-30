import { useMemo, useState } from 'react'
import { groupBlocksByCourse, scheduleCsv, scheduleFileName, sortSlots, Timetable, type ScheduleCsvKind } from '@/entities/schedule'
import type { ScheduleSlot, Term } from '@/shared/api'
import { downloadText, errorMessage, matches } from '@/shared/lib'
import { Badge, Button, Card, CardHeader, DataTable, RowButton, DownloadIcon, SearchInput, SegmentedChoice, SelectInput, useToast, type Column } from '@/shared/ui'

type Mode = 'block' | 'teacher' | 'room' | 'all'

const MODES: { value: Mode; label: string }[] = [
  { value: 'block', label: 'By block' },
  { value: 'teacher', label: 'By teacher' },
  { value: 'room', label: 'By room' },
  { value: 'all', label: 'All classes' },
]

const UNASSIGNED = '__unassigned'

/** Entity id and name of a slot for each grid mode. */
const entityOf: Record<Exclude<Mode, 'all'>, (s: ScheduleSlot) => [string, string]> = {
  block: (s) => [s.blockId, s.blockName],
  teacher: (s) => [s.facultyId ?? UNASSIGNED, s.facultyName ?? 'Unassigned (vacated)'],
  room: (s) => [s.roomId ?? UNASSIGNED, s.roomName ?? 'No room'],
}

/** What the second line of a class card shows in each mode. */
const detailOf: Record<Exclude<Mode, 'all'>, (s: ScheduleSlot) => string> = {
  block: (s) => `${s.roomName ?? 'No room'} · ${s.facultyName ?? 'Unassigned'}`,
  teacher: (s) => `${[s.blockName, ...s.mergedWith].join(' + ')} · ${s.roomName ?? 'No room'}`,
  room: (s) => `${[s.blockName, ...s.mergedWith].join(' + ')} · ${s.facultyName ?? 'Unassigned'}`,
}

const COLUMNS: Column<ScheduleSlot>[] = [
  { key: 'day', header: 'Day', render: (s) => s.day },
  { key: 'time', header: 'Time', render: (s) => <span className="whitespace-nowrap tabular-nums">{`${s.start}–${s.end}`}</span> },
  {
    key: 'subject',
    header: 'Subject',
    render: (s) => (
      <span>
        <span className="font-semibold text-fg">{s.subjectCode}</span>{' '}
        <span className="text-muted">{s.sessionType === 'lab' ? 'Lab' : 'Lecture'}</span>
        <span className="block text-xs text-muted">{s.subjectTitle}</span>
      </span>
    ),
  },
  {
    key: 'block',
    header: 'Block',
    render: (s) => (
      <span>
        {s.blockName}
        {s.mergedWith.length > 0 && <span className="block text-xs text-muted">Merged with {s.mergedWith.join(', ')}</span>}
      </span>
    ),
  },
  {
    key: 'room',
    header: 'Room',
    render: (s) => (
      <span>
        {s.roomName ?? '—'}
        {s.isBorrowed && <span className="block text-xs text-muted">Borrowed, standby {s.standbyRoomName}</span>}
      </span>
    ),
  },
  {
    key: 'teacher',
    header: 'Teacher',
    render: (s) => (s.facultyName ? s.facultyName : <Badge tone="danger">Unassigned</Badge>),
  },
  { key: 'status', header: 'Status', hideOnMobile: true, render: (s) => (s.isLocked ? <Badge tone="accent">Manual override</Badge> : <span className="text-muted">Auto</span>) },
]

/**
 * Master Schedule view (flowchart 18 and 20, 3.13): a weekly grid per block,
 * teacher or room, or the full list, with the term-stamped CSV downloads
 * (flowchart 23 file types).
 */
export function MasterScheduleView({
  slots,
  term,
  onSelectSlot,
  title = 'Master Schedule',
}: {
  slots: ScheduleSlot[]
  term: Term
  /** Makes classes clickable in the grid and the list (Problem Reports manual override). */
  onSelectSlot?: (slot: ScheduleSlot) => void
  title?: string
}) {
  const toast = useToast()
  const [mode, setMode] = useState<Mode>('block')
  const [picked, setPicked] = useState<Record<Exclude<Mode, 'all'>, string>>({ block: '', teacher: '', room: '' })
  const [query, setQuery] = useState('')

  const entities = useMemo(() => {
    if (mode === 'all') return []
    const map = new Map<string, string>()
    for (const s of slots) {
      const [id, name] = entityOf[mode](s)
      map.set(id, name)
    }
    return [...map].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
  }, [slots, mode])

  const blockGroups = useMemo(() => (mode === 'block' ? groupBlocksByCourse(slots) : undefined), [slots, mode])

  const selectedId = mode === 'all' ? '' : entities.some((e) => e.value === picked[mode]) ? picked[mode] : (entities[0]?.value ?? '')
  const selectedName = entities.find((e) => e.value === selectedId)?.label ?? ''
  const entitySlots = mode === 'all' ? [] : slots.filter((s) => entityOf[mode](s)[0] === selectedId)
  const listed = mode === 'all' ? sortSlots(slots).filter((s) => matches(query, s.subjectCode, s.subjectTitle, s.blockName, s.roomName, s.facultyName, s.day)) : []

  function download(kind: ScheduleCsvKind, rows: ScheduleSlot[], name?: string) {
    if (rows.length === 0) {
      toast.info('No generated schedule found for this selection (E5.1).')
      return
    }
    const fileName = scheduleFileName(kind, term, name)
    try {
      downloadText(fileName, scheduleCsv(kind, rows))
      toast.success(`CSV export complete: ${fileName}`)
    } catch (error) {
      toast.error(`The file could not be saved (E5.2). ${errorMessage(error, 'Try again.')}`)
    }
  }

  return (
    <Card aria-labelledby="master-title" className="p-4 sm:p-6">
      <CardHeader
        titleId="master-title"
        title={title}
        description="Weekly view by block, teacher or room, with CSV downloads"
        action={
          <Button variant="ghost" onClick={() => download('master', slots)}>
            <DownloadIcon width={16} height={16} aria-hidden="true" />
            <span className="hidden sm:inline">Master Room-by-Room CSV</span>
            <span className="sm:hidden">Master CSV</span>
          </Button>
        }
      />

      <div className="mt-5 flex flex-wrap items-end gap-4">
        <SegmentedChoice legend="View" options={MODES} value={mode} onChange={setMode} />
        {mode !== 'all' ? (
          <>
            <SelectInput
              label={mode === 'block' ? 'Block' : mode === 'teacher' ? 'Teacher' : 'Room'}
              className="w-full sm:w-64"
              value={selectedId}
              onChange={(e) => setPicked((p) => ({ ...p, [mode]: e.target.value }))}
              options={entities}
              groups={blockGroups}
            />
            {selectedId !== UNASSIGNED && (
              <Button variant="ghost" onClick={() => download(mode, entitySlots, selectedName)}>
                <DownloadIcon width={16} height={16} aria-hidden="true" />
                {mode === 'block' ? 'Block CSV' : mode === 'teacher' ? 'Teacher CSV' : 'Room CSV'}
              </Button>
            )}
          </>
        ) : (
          <SearchInput value={query} onChange={setQuery} label="Search classes" />
        )}
      </div>

      <div className="mt-5">
        {mode === 'all' ? (
          <DataTable
            columns={COLUMNS}
            rows={listed}
            rowKey={(s) => s.id}
            caption={`All classes of ${term.label}`}
            empty={query ? 'No class matches your search.' : 'No classes yet.'}
            actions={
              onSelectSlot
                ? (s) => (
                    <RowButton onClick={() => onSelectSlot(s)} label={`Edit ${s.subjectCode} ${s.blockName} ${s.day} ${s.start}`}>
                      Edit
                    </RowButton>
                  )
                : undefined
            }
          />
        ) : (
          <>
            <Timetable slots={entitySlots} caption={`Weekly schedule of ${selectedName}`} detail={detailOf[mode]} onSelect={onSelectSlot} />
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legend">
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded-sm border-l-4 border-accent bg-accent-soft" /> Lecture
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded-sm border-l-4 border-warn bg-warn-soft" /> Lab
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded-sm border-l-4 border-danger bg-brand-red-soft" /> No teacher
              </li>
            </ul>
          </>
        )}
      </div>
    </Card>
  )
}
