/** Inserts or replaces a row by id. */
export const upsert = <T extends { id: string }>(rows: T[], row: T): T[] =>
  rows.some((r) => r.id === row.id) ? rows.map((r) => (r.id === row.id ? row : r)) : [...rows, row]

/** Applies a delete (updated = null) or an update. */
export const applyAction = <T extends { id: string }>(rows: T[], row: T, updated: T | null): T[] =>
  updated ? rows.map((r) => (r.id === row.id ? updated : r)) : rows.filter((r) => r.id !== row.id)

/** "13:30" → "1:30 PM". */
export function formatTime(value: string | null | undefined): string {
  if (!value) return '—'
  const [h, m] = value.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`
}

/** "2025-08-11" → "Aug 11, 2025". */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(`${value}T00:00:00`)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Plain number field value → number or null. */
export const toNumberOrNull = (value: string): number | null => (value.trim() === '' ? null : Number(value))
