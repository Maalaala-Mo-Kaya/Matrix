import type { ScheduleSlot } from '@/shared/api'

export interface BlockGroup {
  label: string
  options: { value: string; label: string }[]
}

const collator = new Intl.Collator(undefined, { numeric: true })

/**
 * Groups the blocks found in `slots` by course for a grouped picker. Groups are
 * sorted by course code, options by year level then block name. Option values
 * are the block ids; a label gets the year only when the name lacks it.
 */
export function groupBlocksByCourse(slots: ScheduleSlot[]): BlockGroup[] {
  const blocks = new Map<string, ScheduleSlot>()
  for (const s of slots) if (!blocks.has(s.blockId)) blocks.set(s.blockId, s)
  const byCourse = new Map<string, ScheduleSlot[]>()
  for (const b of blocks.values()) byCourse.set(b.courseCode, [...(byCourse.get(b.courseCode) ?? []), b])
  return [...byCourse]
    .sort(([a], [b]) => collator.compare(a, b))
    .map(([code, list]) => ({
      label: code,
      options: list
        .sort((a, b) => a.yearLevel - b.yearLevel || collator.compare(a.blockName, b.blockName))
        .map((b) => ({ value: b.blockId, label: b.blockName.includes(String(b.yearLevel)) ? b.blockName : `${b.blockName} (Year ${b.yearLevel})` })),
    }))
}
