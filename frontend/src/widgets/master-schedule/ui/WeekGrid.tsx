import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import type { Day, ScheduleSlot } from '@/shared/api'
import { DAY_LIST } from '@/shared/api'

const ROW_MINUTES = 30
const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}
const toTime24 = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
const clock = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(minutes % 60).padStart(2, '0')} ${suffix}`
}

/** Blue, teal and indigo tints. Red is reserved for conflicts (a class with no teacher). */
const PALETTE = [
  'border-[var(--slot-1-border)] bg-[var(--slot-1-bg)]',
  'border-[var(--slot-2-border)] bg-[var(--slot-2-bg)]',
  'border-[var(--slot-3-border)] bg-[var(--slot-3-bg)]',
  'border-[var(--slot-4-border)] bg-[var(--slot-4-bg)]',
  'border-[var(--slot-5-border)] bg-[var(--slot-5-bg)]',
  'border-[var(--slot-6-border)] bg-[var(--slot-6-bg)]',
]
const CONFLICT = 'border-danger bg-brand-red-soft'

/** Deterministic: the same course code always gets the same tint. */
function tintFor(key: string): string {
  let hash = 0
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return PALETTE[hash % PALETTE.length]
}

interface WeekGridProps {
  slots: ScheduleSlot[]
  caption: string
  /** Second line of a class block (for example the room in a block view). */
  detail: (slot: ScheduleSlot) => string
  /** Makes each class block a button (for example to resolve or override it). */
  onSelect?: (slot: ScheduleSlot) => void
  /** Enables dragging a class block onto another day/time slot. */
  onMove?: (slot: ScheduleSlot, day: Day, start: string, end: string) => void
}

function DropCell({ day, startMinutes, col, row }: { day: Day; startMinutes: number; col: number; row: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${day}|${startMinutes}`, data: { day, startMinutes } })
  return (
    <div
      ref={setNodeRef}
      aria-hidden="true"
      className={isOver ? 'bg-accent-soft/70 ring-1 ring-inset ring-accent/50' : undefined}
      style={{ gridColumn: col, gridRow: row }}
    />
  )
}

function SlotBlock({
  slot: s,
  row,
  span,
  detail,
  onSelect,
  draggable,
}: {
  slot: ScheduleSlot
  row: number
  span: number
  detail: (slot: ScheduleSlot) => string
  onSelect?: (slot: ScheduleSlot) => void
  draggable: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: s.id,
    data: { slot: s },
    disabled: !draggable,
  })
  const tone = s.facultyId === null ? CONFLICT : tintFor(s.courseCode)
  const blocks = [s.blockName, ...s.mergedWith].join(' + ')
  const label = `${s.subjectCode} ${s.sessionType}, ${s.day} ${clock(toMinutes(s.start))} to ${clock(toMinutes(s.end))}, ${detail(s)}${
    s.isBorrowed ? `, borrowed room, standby ${s.standbyRoomName ?? ''}` : ''
  }${s.isLocked ? ', manual override' : ''}`
  const Block = onSelect ? 'button' : 'div'
  const translate = transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined

  return (
    <Block
      ref={setNodeRef}
      type={onSelect ? 'button' : undefined}
      onClick={onSelect ? () => onSelect(s) : undefined}
      title={`${s.subjectTitle}\n${blocks}\n${detail(s)}${draggable ? '\nDrag to move · Click to edit' : ''}`}
      className={`relative m-0.5 overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-left leading-tight text-fg ${tone} ${
        isDragging ? 'z-20 opacity-90 shadow-lg ring-2 ring-accent' : 'z-0 transition-colors duration-150'
      } ${draggable ? 'touch-none select-none cursor-grab active:cursor-grabbing' : onSelect ? 'cursor-pointer' : ''} ${
        onSelect || draggable ? 'hover:brightness-95 focus-visible:outline-2 focus-visible:outline-focus' : ''
      }`}
      style={{
        gridColumn: DAY_LIST.indexOf(s.day) + 2,
        gridRow: `${row} / span ${span}`,
        ...(translate ? { transform: translate } : {}),
      }}
      {...(draggable ? { ...listeners, ...attributes } : {})}
    >
      <span className="sr-only">{onSelect ? `Edit ${label}` : label}</span>
      <span aria-hidden="true" className="block truncate font-display font-semibold">
        {s.subjectCode}
        <span className="ml-1 font-normal text-muted">{s.sessionType === 'lab' ? 'Lab' : 'Lec'}</span>
        {s.isLocked && <span className="ml-1 font-medium text-accent">· Override</span>}
      </span>
      <span aria-hidden="true" className="block truncate text-muted">
        {detail(s)}
      </span>
      {span > 2 && (
        <span aria-hidden="true" className="block truncate text-muted tabular-nums">
          {s.start}–{s.end}
          {s.isBorrowed && ' · Borrowed'}
        </span>
      )}
    </Block>
  )
}

/**
 * The week grid (Mon to Sat, 30-minute rows) for one block, teacher or room
 * (flowchart 20, 3.13): days across, periods down, hairline rules, solid class
 * blocks. A merged class shows once. It scrolls inside its own container, so
 * it never widens the page.
 */
export function WeekGrid({ slots, caption, detail, onSelect, onMove }: WeekGridProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const seen = new Set<string>()
  const shown = slots.filter((s) => {
    const key = s.mergedGroupId ? `${s.mergedGroupId}|${s.day}` : s.id
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const starts = shown.map((s) => toMinutes(s.start))
  const ends = shown.map((s) => toMinutes(s.end))
  const first = Math.floor(Math.min(7 * 60 + 30, ...starts) / 60) * 60
  const last = Math.ceil(Math.max(17 * 60 + 30, ...ends) / 60) * 60
  const rows = (last - first) / ROW_MINUTES
  const hours = Array.from({ length: (last - first) / 60 }, (_, i) => first + i * 60)

  function handleDragEnd(event: DragEndEvent) {
    if (!onMove || !event.over) return
    const slot = event.active.data.current?.slot as ScheduleSlot | undefined
    const target = event.over.data.current as { day?: Day; startMinutes?: number } | undefined
    if (!slot || !target?.day || target.startMinutes === undefined) return
    const duration = Math.max(ROW_MINUTES, toMinutes(slot.end) - toMinutes(slot.start))
    const newStart = toTime24(target.startMinutes)
    const newEnd = toTime24(target.startMinutes + duration)
    if (target.day === slot.day && newStart === slot.start) return
    onMove(slot, target.day, newStart, newEnd)
  }

  const grid = (
    <div className="max-w-full overflow-x-auto border-t border-line">
      <div
        role="region"
        aria-label={caption}
        className="grid min-w-[52rem] text-sm"
        style={{ gridTemplateColumns: '4.5rem repeat(6, minmax(0, 1fr))', gridTemplateRows: `2.5rem repeat(${rows}, 1.75rem)` }}
      >
        <div className="sticky left-0 z-10 border-b border-line bg-surface" />
        {DAY_LIST.map((day, i) => (
          <div
            key={day}
            className="flex items-center justify-center border-b border-l border-line bg-surface font-display text-sm font-semibold text-fg"
            style={{ gridColumn: i + 2, gridRow: 1 }}
          >
            {day}
          </div>
        ))}

        {hours.map((h, i) => (
          <div
            key={h}
            aria-hidden="true"
            className="sticky left-0 z-10 border-t border-line bg-surface px-2 pt-1 text-sm text-muted tabular-nums"
            style={{ gridColumn: 1, gridRow: `${i * 2 + 2} / span 2` }}
          >
            {clock(h)}
          </div>
        ))}
        {DAY_LIST.map((day, d) =>
          hours.map((h, i) => (
            <div key={`${day}-${h}`} aria-hidden="true" className="border-t border-l border-line" style={{ gridColumn: d + 2, gridRow: `${i * 2 + 2} / span 2` }} />
          )),
        )}

        {onMove &&
          DAY_LIST.map((day, d) =>
            Array.from({ length: rows }, (_, r) => (
              <DropCell key={`drop-${day}-${r}`} day={day} startMinutes={first + r * ROW_MINUTES} col={d + 2} row={r + 2} />
            )),
          )}

        {shown.map((s) => {
          const row = (toMinutes(s.start) - first) / ROW_MINUTES + 2
          const span = Math.max(1, (toMinutes(s.end) - toMinutes(s.start)) / ROW_MINUTES)
          return <SlotBlock key={s.id} slot={s} row={row} span={span} detail={detail} onSelect={onSelect} draggable={Boolean(onMove)} />
        })}
      </div>
    </div>
  )

  return onMove ? (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      {grid}
    </DndContext>
  ) : (
    grid
  )
}
