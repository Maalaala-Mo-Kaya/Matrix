import type { Capacity } from '@/shared/api'

/** True when the check found something worth showing before the administrator generates. */
export function hasCapacityIssues(c: Capacity): boolean {
  return c.shortUnits > 0 || c.noTeacher.length > 0 || c.blocks.length > 0
}
