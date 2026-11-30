import type { ScheduleSlot } from '@/shared/api'
import { DAY_LIST } from '@/shared/api'

const ROW_MINUTES = 30
const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}
const clock = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(minutes % 60).padStart(2, '0')} ${suffix}`
}

interface TimetableProps {
  slots: ScheduleSlot[]
  caption: string
  /** Second line of a class card (for example the room in a block view). */
  detail: (slot: ScheduleSlot) => string
  /** Makes each class card a button (for example to resolve or override it). */
  onSelect?: (slot: ScheduleSlot) => void
}

/**
 * Weekly grid (Mon to Sat, 30-minute rows) for one block, teacher or room
 * (flowchart 20, 3.13). A merged class shows once, with its partner blocks.
 * Scrolls sideways on small screens.
 */
export function Timetable({ slots, caption, detail, onSelect }: TimetableProps) {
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

  return (
    <div className="relative overflow-x-auto rounded-xl border border-line">
      <div
        role="region"
        aria-label={caption}
        className="grid min-w-[52rem] text-xs"
        style={{ gridTemplateColumns: '4.5rem repeat(6, minmax(0, 1fr))', gridTemplateRows: `2.5rem repeat(${rows}, 1.6rem)` }}
      >
        <div className="sticky left-0 z-10 border-b border-line bg-surface-2" />
        {DAY_LIST.map((day, i) => (
          <div
            key={day}
            className="flex items-center justify-center border-b border-l border-line bg-surface-2 font-display text-xs font-semibold tracking-wide text-muted uppercase"
            style={{ gridColumn: i + 2, gridRow: 1 }}
          >
            {day}
          </div>
        ))}

        {hours.map((h, i) => (
          <div
            key={h}
            aria-hidden="true"
            className="sticky left-0 z-10 border-t border-line bg-surface px-2 pt-1 text-[11px] text-muted tabular-nums"
            style={{ gridColumn: 1, gridRow: `${i * 2 + 2} / span 2` }}
          >
            {clock(h)}
          </div>
        ))}
        {DAY_LIST.map((day, d) =>
          hours.map((h, i) => (
            <div key={`${day}-${h}`} aria-hidden="true" className="border-t border-l border-line/70" style={{ gridColumn: d + 2, gridRow: `${i * 2 + 2} / span 2` }} />
          )),
        )}

        {shown.map((s) => {
          const row = (toMinutes(s.start) - first) / ROW_MINUTES + 2
          const span = Math.max(1, (toMinutes(s.end) - toMinutes(s.start)) / ROW_MINUTES)
          const unassigned = s.facultyId === null
          const tone = unassigned
            ? 'border-danger bg-brand-red-soft'
            : s.sessionType === 'lab'
              ? 'border-warn bg-warn-soft'
              : 'border-accent bg-accent-soft'
          const blocks = [s.blockName, ...s.mergedWith].join(' + ')
          const label = `${s.subjectCode} ${s.sessionType}, ${s.day} ${clock(toMinutes(s.start))} to ${clock(toMinutes(s.end))}, ${detail(s)}${
            s.isBorrowed ? `, borrowed room, standby ${s.standbyRoomName ?? ''}` : ''
          }${s.isLocked ? ', manual override' : ''}`
          const Card = onSelect ? 'button' : 'div'
          return (
            <Card
              key={s.id}
              type={onSelect ? 'button' : undefined}
              onClick={onSelect ? () => onSelect(s) : undefined}
              title={`${s.subjectTitle}\n${blocks}\n${detail(s)}`}
              className={`relative z-0 m-0.5 overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-left leading-tight text-fg ${tone} ${
                onSelect ? 'cursor-pointer transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-focus' : ''
              }`}
              style={{ gridColumn: DAY_LIST.indexOf(s.day) + 2, gridRow: `${row} / span ${span}` }}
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
                <span aria-hidden="true" className="block truncate text-muted">
                  {s.start}–{s.end}
                  {s.isBorrowed && ' · Borrowed'}
                </span>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
