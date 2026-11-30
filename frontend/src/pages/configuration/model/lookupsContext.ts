import { createContext, useContext } from 'react'
import type { Lookups } from '@/shared/api'

export interface LookupsValue {
  /** null until the first load finishes. */
  data: Lookups | null
  /** Refetch after a change to reference data (departments, room types, programs…). */
  reload: () => void
}

export const LookupsContext = createContext<LookupsValue | null>(null)

export function useLookups(): LookupsValue {
  const value = useContext(LookupsContext)
  if (!value) throw new Error('useLookups must be used inside <LookupsProvider>')
  return value
}

/** Name of a row by id, or a dash. */
export const nameOf = <T extends { id: string }>(rows: T[] | undefined, id: string | null | undefined, pick: (row: T) => string) => {
  const row = id ? rows?.find((r) => r.id === id) : undefined
  return row ? pick(row) : '—'
}
