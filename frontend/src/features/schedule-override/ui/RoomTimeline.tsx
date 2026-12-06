import { useEffect, useMemo, useState } from 'react'
import { DAY_LIST, scheduleApi, type ScheduleSlot } from '@/shared/api'
import { Skeleton } from '@/shared/ui'

interface RoomTimelineProps {
  roomId: string
  roomName: string
  /** Days and times being proposed in the form; drawn as a dashed band. */
  days: string[]
  start: string
  end: string
  /** The class being edited: it is not counted as a clash with itself. */
  ignoreEntryId?: string
}

const toMinutes = (time: string) => {
  const [h = '0', m = '0'] = time.split(':')
  return Number(h) * 60 + Number(m)
}
const hourLabel = (minutes: number) => `${Math.floor(minutes / 60)}:00`
const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd

/**
 * "Blocks using this room": one row per day, each class in the room drawn at its
 * time, plus the time being proposed. A class that overlaps the proposal is red.
 * Below 640px the same data is a plain list per day.
 */
export function RoomTimeline({ roomId, roomName, days, start, end, ignoreEntryId }: RoomTimelineProps) {
  const [slots, setSlots] = useState<ScheduleSlot[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    scheduleApi
      .view()
      .then((view) => {
        if (!cancelled) setSlots(view.slots)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const inRoom = useMemo(() => {
    const seen = new Set<string>()
    return (slots ?? []).filter((s) => {
      if (s.roomId !== roomId || s.id === ignoreEntryId) return false
      const key = s.mergedGroupId ? `${s.mergedGroupId}|${s.day}` : s.id
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [slots, roomId, ignoreEntryId])

  const pStart = toMinutes(start)
  const pEnd = toMinutes(end)
  const proposed = start !== '' && end !== '' && pEnd > pStart

  const range = useMemo(() => {
    const times = inRoom.flatMap((s) => [toMinutes(s.start), toMinutes(s.end)])
    if (proposed) times.push(pStart, pEnd)
    const lo = Math.min(7 * 60, ...times)
    const hi = Math.max(21 * 60, ...times)
    return { from: Math.floor(lo / 60) * 60, to: Math.ceil(hi / 60) * 60 }
  }, [inRoom, proposed, pStart, pEnd])

  const clashes = useMemo(
    () =>
      proposed
        ? inRoom.filter((s) => days.includes(s.day) && overlaps(toMinutes(s.start), toMinutes(s.end), pStart, pEnd))
        : [],
    [inRoom, days, proposed, pStart, pEnd],
  )
  const clashIds = new Set(clashes.map((s) => s.id))

  if (failed) return <p className="text-sm text-muted">The room timetable could not be loaded.</p>
  if (!slots) return <Skeleton className="h-40" />

  const span = range.to - range.from
  const pct = (minutes: number) => `${((minutes - range.from) / span) * 100}%`
  const hours: number[] = []
  for (let t = range.from; t <= range.to; t += 120) hours.push(t)

  return (
    <section aria-labelledby="room-timeline-title" className="rounded-xl border border-line bg-surface-2 p-3 sm:p-4">
      <h3 id="room-timeline-title" className="text-sm font-bold text-fg">
        Blocks using {roomName}
      </h3>
      <p role="status" className={`mt-0.5 text-sm ${clashes.length > 0 ? 'font-medium text-danger' : 'text-muted'}`}>
        {!proposed
          ? 'Set a start and end time to compare it with the room.'
          : clashes.length > 0
            ? `Clashes with ${clashes.map((s) => `${s.blockName} (${s.day} ${s.start}-${s.end})`).join(', ')}.`
            : 'The room is free at the proposed time.'}
      </p>

      {/* Wide screens: a bar per day. */}
      <div className="mt-3 hidden sm:block">
        <div className="ml-12 flex justify-between text-xs text-muted" aria-hidden="true">
          {hours.map((t) => (
            <span key={t}>{hourLabel(t)}</span>
          ))}
        </div>
        <ul className="mt-1 space-y-1.5">
          {DAY_LIST.map((day) => {
            const items = inRoom.filter((s) => s.day === day)
            return (
              <li key={day} className="flex items-center gap-2">
                <span className="w-10 shrink-0 text-sm font-semibold text-fg">{day}</span>
                <div className="relative h-9 min-w-0 flex-1 rounded-md border border-line bg-surface">
                  {items.map((s) => (
                    <div
                      key={s.id}
                      title={`${s.blockName} · ${s.subjectCode} · ${s.start}-${s.end}`}
                      style={{
                        left: `calc(${pct(toMinutes(s.start))} + 1px)`,
                        width: `calc(${((toMinutes(s.end) - toMinutes(s.start)) / span) * 100}% - 2px)`,
                      }}
                      className={`absolute inset-y-0.5 truncate rounded px-1.5 text-xs font-semibold leading-8 ${
                        clashIds.has(s.id) ? 'bg-brand-red-soft text-danger ring-2 ring-danger' : 'bg-accent-soft text-accent'
                      }`}
                    >
                      {s.blockName}
                    </div>
                  ))}
                  {proposed && days.includes(day) && (
                    <div
                      aria-hidden="true"
                      style={{ left: pct(pStart), width: `${((pEnd - pStart) / span) * 100}%` }}
                      className="absolute inset-y-0 rounded border-2 border-dashed border-accent bg-accent/10"
                    />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {/* Phones: one list per day. */}
      <ul className="mt-3 space-y-2 sm:hidden">
        {DAY_LIST.map((day) => {
          const items = inRoom.filter((s) => s.day === day).sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
          const proposedToday = proposed && days.includes(day)
          return (
            <li key={day} className="rounded-lg border border-line bg-surface p-2.5">
              <p className="text-sm font-semibold text-fg">{day}</p>
              {items.length === 0 && !proposedToday && <p className="text-xs text-muted">Free all day</p>}
              <ul className="mt-1 space-y-1">
                {items.map((s) => (
                  <li key={s.id} className={`text-sm ${clashIds.has(s.id) ? 'font-semibold text-danger' : 'text-fg'}`}>
                    {s.start}-{s.end} · {s.blockName} · {s.subjectCode}
                  </li>
                ))}
                {proposedToday && <li className="text-sm font-medium text-accent">{start}-{end} · proposed</li>}
              </ul>
            </li>
          )
        })}
      </ul>

      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-accent-soft ring-1 ring-accent" aria-hidden="true" />A class in this room
        </span>
        <span>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-dashed border-accent" aria-hidden="true" />
          Proposed time
        </span>
        <span>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-brand-red-soft ring-1 ring-danger" aria-hidden="true" />
          Clash
        </span>
      </p>
    </section>
  )
}
