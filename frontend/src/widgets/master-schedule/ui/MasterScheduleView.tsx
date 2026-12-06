import { useMemo, useState } from 'react'
import { groupBlocksByCourse, scheduleFileName, scheduleSheet, sortSlots, type ScheduleCsvKind } from '@/entities/schedule'
import type { Day, ScheduleSlot, Term } from '@/shared/api'
import { downloadTable, errorMessage, formatLabel, matches } from '@/shared/lib'
import {
  Badge,
  Button,
  DataTable,
  DownloadIcon,
  RowButton,
  SearchInput,
  Section,
  SectionHeader,
  SegmentedChoice,
  SelectInput,
  useFormatChoice,
  useToast,
  type Column,
} from '@/shared/ui'
import { WeekGrid } from './WeekGrid'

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

/** What the second line of a class block shows in each mode. */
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
        <span className="block text-sm text-muted">{s.subjectTitle}</span>
      </span>
    ),
  },
  {
    key: 'block',
    header: 'Block',
    render: (s) => (
      <span>
        {s.blockName}
        {s.mergedWith.length > 0 && <span className="block text-sm text-muted">Merged with {s.mergedWith.join(', ')}</span>}
      </span>
    ),
  },
  {
    key: 'room',
    header: 'Room',
    render: (s) => (
      <span>
        {s.roomName ?? '—'}
        {s.isBorrowed && <span className="block text-sm text-muted">Borrowed, standby {s.standbyRoomName}</span>}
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
 * Master timetable (flowchart 18 and 20, 3.13): a weekly grid per block,
 * teacher or room, or the full list, with the term-stamped CSV downloads
 * (flowchart 23 file types).
 */
export function MasterScheduleView({
  slots,
  term,
  onSelectSlot,
  onMoveSlot,
  title = 'Master Schedule',
}: {
  slots: ScheduleSlot[]
  term: Term
  /** Makes classes clickable in the grid and the list (Problem Reports manual override). */
  onSelectSlot?: (slot: ScheduleSlot) => void
  /** Enables dragging class blocks to another day/time slot in the weekly grid. */
  onMoveSlot?: (slot: ScheduleSlot, day: Day, start: string, end: string) => void
  title?: string
}) {
  const toast = useToast()
  const { choose, dialog: formatDialog } = useFormatChoice('Export schedule', 'Choose a file format.')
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
      toast.info('No generated schedule found for this selection.')
      return
    }
    choose(async (format) => {
      try {
        const fileName = await downloadTable(scheduleFileName(kind, term, name), format, scheduleSheet(kind, rows))
        toast.success(`${formatLabel(format)} export complete: ${fileName}`)
      } catch (error) {
        toast.error(`The file could not be saved. ${errorMessage(error, 'Try again.')}`)
      }
    })
  }

  return (
    <Section aria-labelledby="master-title" className="overflow-hidden">
      <div className="p-5 pb-0 sm:p-6 sm:pb-0">
        <SectionHeader
          titleId="master-title"
          title={title}
          description="Weekly view by block, teacher or room, with CSV or Excel export"
          action={
            <Button variant="secondary" onClick={() => download('master', slots)}>
              <DownloadIcon width={16} height={16} aria-hidden="true" />
              <span className="hidden sm:inline">Export master (by room)</span>
              <span className="sm:hidden">Export master</span>
            </Button>
          }
        />

        <div className="mt-5 flex flex-wrap items-end gap-4">
          <SegmentedChoice legend="View" hideLegend options={MODES} value={mode} onChange={setMode} />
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
                <Button variant="secondary" onClick={() => download(mode, entitySlots, selectedName)}>
                  <DownloadIcon width={16} height={16} aria-hidden="true" />
                  {mode === 'block' ? 'Export block' : mode === 'teacher' ? 'Export teacher' : 'Export room'}
                </Button>
              )}
            </>
          ) : (
            <SearchInput value={query} onChange={setQuery} label="Search classes" />
          )}
        </div>
      </div>

      {mode === 'all' ? (
        <div className="p-5 pt-5 sm:p-6 sm:pt-5">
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
        </div>
      ) : (
        <div className="mt-5">
          <WeekGrid slots={entitySlots} allSlots={slots} caption={`Weekly schedule of ${selectedName}`} detail={detailOf[mode]} onSelect={onSelectSlot} onMove={onMoveSlot} />
          <p className="border-t border-line px-5 py-3 text-sm text-muted sm:px-6">
            Colours group classes by course. Red marks a class with no teacher.{onMoveSlot ? ' Drag a class to move it (red slots are busy elsewhere), or click to edit.' : ''}
          </p>
        </div>
      )}
      {formatDialog}
    </Section>
  )
}
